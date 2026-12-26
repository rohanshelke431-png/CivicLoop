import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import sharp from 'sharp';
import { openStore } from '../src/store.js';
import { createApp } from '../src/app.js';
import { randomUUID } from 'node:crypto';

test('CivicLoop workflow', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'civic-'));
  const uri = process.env.TEST_MONGO_PORT
    ? 'mongodb://127.0.0.1:' +
      Number(process.env.TEST_MONGO_PORT) +
      '/test_' +
      randomUUID().replaceAll('-', '')
    : '';
  const db = await openStore({ uri, dir });
  const server = createApp(db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    server.close();
    await db.close();
    await rm(dir, { recursive: true, force: true });
  });
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  function client() {
    let cookie = '';
    return async (path, method = 'GET', data, expected = 200) => {
      const form = data instanceof FormData;
      const response = await fetch(url + path, {
        method,
        headers: {
          cookie,
          'X-CivicLoop': '1',
          ...(!form && { 'Content-Type': 'application/json' }),
        },
        body: form ? data : JSON.stringify(data),
      });
      if (response.headers.has('set-cookie'))
        cookie = response.headers.get('set-cookie').split(';')[0];
      const body = await response.json();
      assert.equal(
        response.status,
        expected,
        path + ' ' + JSON.stringify(body),
      );
      return body;
    };
  }
  const resident = client(),
    officer = client(),
    admin = client(),
    other = client();
  const credentials = (name) => ({
    name,
    email: name + '@example.test',
    password: 'test-pw-123',
    role: 'admin',
  });
  let worker, issue;
  await t.test(
    'anonymous reads, session checks and citizen registration',
    async () => {
      await other('/issues/mine', 'GET', undefined, 401);
      await other('/issues', 'POST', {}, 401);
      const u = (
        await resident('/auth/register', 'POST', credentials('resident'))
      ).user;
      assert.equal(u.role, 'citizen');
      assert.equal(u.hash, undefined);
      await resident('/auth/register', 'POST', credentials('resident'), 409);
      worker = (await officer('/auth/register', 'POST', credentials('worker')))
        .user;
      await admin('/auth/register', 'POST', credentials('admin'));
      const key = 'admin@example.test',
        a = await db.get('users', key);
      await db.put('users', key, { ...a, role: 'admin', rev: 2 }, 1);
      await resident('/admin/users', 'GET', undefined, 403);
      await admin('/admin/users/' + worker.id, 'PATCH', {
        role: 'officer',
        department: 'Roads',
      });
    },
  );
  const fields = {
    category: 'Roads',
    title: 'Pothole at bus stand',
    description: 'Needs urgent attention',
    location: 'Pune',
    lat: 18.5,
    lng: 73.8,
  };
  await t.test(
    'rejects invalid uploads and fields, stores re-encoded images',
    async () => {
      await resident('/issues', 'POST', { ...fields, lat: 120 }, 400);
      function payload(bytes) {
        const data = new FormData();
        for (const [k, v] of Object.entries(fields)) data.append(k, v);
        data.append(
          'image',
          new Blob([bytes], { type: 'image/png' }),
          'sample.png',
        );
        return data;
      }
      await resident('/issues', 'POST', payload('invalid'), 400);
      const bytes = await sharp({
        create: { width: 2, height: 2, channels: 3, background: 'red' },
      })
        .png()
        .toBuffer();
      issue = (await resident('/issues', 'POST', payload(bytes), 201)).issue;
      const photo = await fetch(url.replace('/api/v1', '') + issue.images[0]);
      assert.equal(photo.headers.get('content-type'), 'image/webp');
      assert.equal((await resident('/issues/mine')).issues.length, 1);
      assert.equal((await officer('/issues/mine')).issues.length, 0);
      assert.equal((await other('/issues')).issues[0].owner, undefined);
    },
  );
  const update = async (who, action, data = {}, code = 200) => {
    const result = await who(
      '/issues/' + issue._id + '/' + action,
      'PATCH',
      { rev: issue.rev, ...data },
      code,
    );
    if (result.issue) issue = result.issue;
  };
  await t.test(
    'access controls, claiming, stale updates and routing',
    async () => {
      await update(resident, 'status', { status: 'In Progress' }, 403);
      await update(officer, 'status', { status: 'In Progress' }, 403);
      await update(admin, 'route', { department: 'Drainage' });
      assert.equal((await officer('/issues/queue')).issues.length, 0);
      await update(officer, 'claim', {}, 403);
      await update(admin, 'route', { department: 'Roads' });
      await update(officer, 'claim');
      await update(officer, 'status', { status: 'Resolved' }, 400);
      await update(officer, 'status', { status: 'In Progress' });
      await update(admin, 'status', { status: 'Resolved', rev: 1 }, 409);
      await update(officer, 'status', { status: 'Resolved' });
      assert.equal((await other('/issues/stats')).stats.resolved, 1);
      await update(admin, 'status', { status: 'Reported' });
      await update(admin, 'assign', { id: worker.id });
    },
  );
  await t.test('comments, votes, history and notification state', async () => {
    await update(officer, 'comment', {
      text: 'Inspecting the location today.',
    });
    await update(resident, 'vote');
    assert.equal(issue.upvotes, 1);
    await update(resident, 'vote');
    assert.equal(issue.upvotes, 0);
    assert.equal(issue.comments.length, 1);
    assert.ok(issue.history.length >= 5);
    assert.ok((await resident('/notifications')).items.some((i) => i.unread));
    await resident('/notifications/read', 'POST');
    assert.ok((await resident('/notifications')).items.every((i) => !i.unread));
  });
  await t.test('logout, login and concurrent edits', async () => {
    await resident('/auth/logout', 'POST');
    await resident('/issues/mine', 'GET', undefined, 401);
    await resident('/auth/login', 'POST', credentials('resident'));
    const old = await db.get('issues', issue._id);
    const results = await Promise.all(
      [1, 2].map(() =>
        db.put('issues', issue._id, { ...old, rev: old.rev + 1 }, old.rev),
      ),
    );
    assert.equal(results.filter(Boolean).length, 1);
  });
});
