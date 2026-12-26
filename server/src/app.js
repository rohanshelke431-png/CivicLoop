import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import { randomBytes, randomUUID, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import multer from 'multer';
import sharp from 'sharp';
import { z } from 'zod';
import {
  account,
  canManage,
  departments,
  now,
  present,
  publicUser,
  report,
  statuses,
} from './domain.js';

const str = (min, max) => z.string().trim().min(min).max(max);
const login = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z
    .string()
    .min(8)
    .refine((p) => Buffer.byteLength(p) <= 72),
});
const fields = z
  .object({
    title: str(5, 100),
    description: str(10, 1000),
    location: str(3, 200),
    category: z.enum(departments),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
  })
  .refine((x) => (x.lat === undefined) === (x.lng === undefined));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { files: 3, fileSize: 5 * 1024 * 1024, fields: 8, fieldSize: 8192 },
}).array('image', 3);
const fail = (status, message) => {
  throw Object.assign(new Error(message), { codeStatus: status });
};
const digest = (token) => createHash('sha256').update(token).digest('hex');
const auth = (req, res, next) =>
  req.user ? next() : fail(401, 'Please sign in to continue.');
const admin = (req, res, next) =>
  req.user?.role === 'admin'
    ? next()
    : fail(403, 'Administrator access required.');
const conflict = () => fail(409, 'This record changed. Refresh and try again.');
const cookie = {
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.SECURE_COOKIE === 'true',
  path: '/',
};
const duration = 7 * 86400000;

async function photo(file) {
  try {
    const pipeline = sharp(file.buffer, { limitInputPixels: 24000000 });
    if (!['jpeg', 'png', 'webp'].includes((await pipeline.metadata()).format))
      throw Error();
    const bytes = await pipeline
      .rotate()
      .resize(1400, 1400, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    return { id: randomUUID(), bytes: bytes.toString('base64'), rev: 1 };
  } catch {
    fail(400, 'Choose a valid JPG, PNG or WebP photo under 24 megapixels.');
  }
}

export function createApp(store) {
  const app = express(),
    api = express.Router();
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          'img-src': [
            "'self'",
            'blob:',
            'data:',
            'https://tile.openstreetmap.org',
          ],
          'upgrade-insecure-requests': null,
        },
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    }),
  );
  app.use('/api/v1', api);
  api.use(express.json({ limit: '24kb' }), async (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // A custom header blocks cross-site form submissions. Do not enable permissive CORS.
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      if (
        req.get('X-CivicLoop') !== '1' ||
        (process.env.PUBLIC_ORIGIN &&
          req.get('origin') !== process.env.PUBLIC_ORIGIN)
      )
        fail(403, 'Untrusted request.');
    }
    const sid = req.headers.cookie?.match(
      /(?:^|; *)civic_sid=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    if (sid) {
      req.key = digest(sid);
      const session = await store.get('sessions', req.key);
      if (session?.until > Date.now())
        req.user = await store.get('users', session.email);
    }
    next();
  });
  const limit = (n) =>
    rateLimit({
      windowMs: 600000,
      limit: n,
      standardHeaders: true,
      legacyHeaders: false,
      message: { message: 'Too many attempts. Please try again later.' },
    });
  const signLimit = limit(30);
  api.get('/health', (req, res) =>
    res.json({ database: store.kind, status: 'ok', departments }),
  );
  api.get('/auth/me', (req, res) =>
    res.json({ user: req.user ? publicUser(req.user) : null }),
  );
  async function signIn(req, res, user) {
    if (req.key) await store.remove('sessions', req.key);
    const token = randomBytes(32).toString('hex');
    await store.put('sessions', digest(token), {
      email: user.email,
      until: Date.now() + duration,
      rev: 1,
    });
    res
      .cookie('civic_sid', token, { ...cookie, maxAge: duration })
      .json({ user: publicUser(user) });
  }
  api.post('/auth/register', signLimit, async (req, res) => {
    const { name, email, password } = login
      .extend({ name: str(2, 60) })
      .parse(req.body);
    const user = await account(name, email, password);
    if (!(await store.put('users', email, user)))
      fail(409, 'This email is already registered.');
    await signIn(req, res, user);
  });
  api.post('/auth/login', signLimit, async (req, res) => {
    const { email, password } = login.parse(req.body),
      u = await store.get('users', email);
    if (!u || !(await bcrypt.compare(password, u.hash)))
      fail(401, 'Email or password is incorrect.');
    await signIn(req, res, u);
  });
  api.post('/auth/logout', async (req, res) => {
    if (req.key) await store.remove('sessions', req.key);
    res.clearCookie('civic_sid', cookie).json({ ok: true });
  });
  api.get('/admin/users', admin, async (req, res) =>
    res.json({ users: (await store.all('users')).map(publicUser) }),
  );
  api.patch('/admin/users/:id', admin, async (req, res) => {
    const { role, department } = z
      .object({
        role: z.enum(['citizen', 'officer', 'admin']),
        department: z.enum(departments).optional(),
      })
      .parse(req.body);
    if (role === 'officer' && !department) fail(400, 'Choose a department.');
    const u = (await store.all('users')).find((x) => x.id === req.params.id);
    if (!u) fail(404, 'Account not found.');
    if (u.id === req.user.id) fail(400, 'You cannot change your own role.');
    const changed = {
      ...u,
      role,
      department: role === 'officer' ? department : '',
      rev: u.rev + 1,
    };
    if (!(await store.put('users', u.email, changed, u.rev))) conflict();
    res.json({ user: publicUser(changed) });
  });
  api.get('/issues/stats', async (req, res) => {
    const issues = await store.all('issues');
    const count = (s) => issues.filter((i) => i.status === s).length;
    res.json({
      stats: {
        total: issues.length,
        reported: count('Reported'),
        inProgress: count('In Progress'),
        resolved: count('Resolved'),
      },
    });
  });
  api.get(['/issues', '/issues/mine', '/issues/queue'], async (req, res) => {
    let list = await store.all('issues');
    if (req.path.endsWith('/mine')) {
      if (!req.user) fail(401, 'Please sign in.');
      list = list.filter((i) => i.owner === req.user.id);
    }
    if (req.path.endsWith('/queue')) {
      if (!['officer', 'admin'].includes(req.user?.role))
        fail(403, 'Staff only.');
      list = list.filter((i) => canManage(req.user, i));
    }
    res.json({
      issues: list
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((i) => present(i, req.user)),
    });
  });
  api.post('/issues', auth, limit(50), upload, async (req, res) => {
    const body = fields.parse(req.body);
    const images = await Promise.all((req.files || []).map(photo));
    const issue = report(
      body,
      req.user.id,
      images.map((i) => '/api/v1/photos/' + i.id),
    );
    try {
      for (const image of images) await store.put('photos', image.id, image);
      await store.put('issues', issue._id, issue);
    } catch (e) {
      await Promise.allSettled(images.map((i) => store.remove('photos', i.id)));
      throw e;
    }
    res.status(201).json({ issue: present(issue, req.user, true) });
  });
  api.get('/photos/:id', async (req, res) => {
    const img = await store.get('photos', req.params.id);
    if (!img) fail(404, 'Image not found.');
    res.type('image/webp').send(Buffer.from(img.bytes, 'base64'));
  });
  async function findIssue(req) {
    const issue = await store.get('issues', req.params.id);
    if (!issue) fail(404, 'Report not found.');
    return issue;
  }
  api.get('/issues/:id', async (req, res) =>
    res.json({ issue: present(await findIssue(req), req.user, true) }),
  );
  api.patch('/issues/:id/:action', auth, limit(180), async (req, res) => {
    const issue = await findIssue(req),
      u = req.user,
      { action } = req.params;
    const at = now(),
      body = req.body || {};
    if (!['vote', 'comment'].includes(action) && !canManage(u, issue))
      fail(403, 'You cannot manage this report.');
    if (body.rev !== issue.rev) conflict();
    const log = (label) => issue.history.push({ label, by: u.name, at });
    switch (action) {
      case 'vote':
        issue.votes = issue.votes.includes(u.id)
          ? issue.votes.filter((id) => id !== u.id)
          : [...issue.votes, u.id];
        break;
      case 'comment':
        issue.comments.push({
          by: u.name,
          text: str(1, 600).parse(body.text),
          at,
        });
        break;
      case 'claim':
        if (
          issue.status === 'Resolved' ||
          (issue.assignee && u.role !== 'admin')
        )
          fail(409, 'This report cannot be claimed.');
        issue.assignee = { id: u.id, name: u.name };
        log('Claimed');
        break;
      case 'assign': {
        if (u.role !== 'admin') fail(403, 'Administrator access required.');
        const officer = (await store.all('users')).find(
          (o) =>
            o.role === 'officer' &&
            o.department === issue.department &&
            o.id === body.id,
        );
        if (!officer)
          fail(400, 'Choose an officer from the assigned department.');
        issue.assignee = { id: officer.id, name: officer.name };
        log('Assigned to ' + officer.name);
        break;
      }
      case 'route':
        if (u.role !== 'admin') fail(403, 'Administrator access required.');
        issue.department = z.enum(departments).parse(body.department);
        issue.assignee = null;
        log('Routed to ' + issue.department);
        break;
      case 'status': {
        if (u.role !== 'admin' && issue.assignee?.id !== u.id)
          fail(403, 'Claim the report first.');
        const target = z.enum(statuses).parse(body.status);
        if (
          target !== statuses[statuses.indexOf(issue.status) + 1] &&
          !(
            u.role === 'admin' &&
            target === 'Reported' &&
            issue.status === 'Resolved'
          )
        )
          fail(400, 'Invalid status transition.');
        if (target === 'Reported') issue.assignee = null;
        issue.status = target;
        log(target);
        break;
      }
      default:
        fail(404, 'Unknown action.');
    }
    const previous = issue.rev++;
    issue.updatedAt = at;
    if (!(await store.put('issues', issue._id, issue, previous))) conflict();
    res.json({ issue: present(issue, u, true) });
  });
  api.get('/notifications', auth, async (req, res) => {
    const items = (await store.all('issues'))
      .filter((i) => i.owner === req.user.id)
      .flatMap((i) =>
        [
          ...i.history.slice(1),
          ...i.comments.map((c) => ({ ...c, label: 'New comment' })),
        ].map((e) => ({
          id: i._id,
          title: i.title,
          at: e.at,
          label: e.label,
          unread: e.at > req.user.readAt,
        })),
      )
      .sort((a, b) => b.at.localeCompare(a.at))
      .slice(0, 50);
    res.json({ items });
  });
  api.post('/notifications/read', auth, async (req, res) => {
    const u = req.user;
    if (
      !(await store.put(
        'users',
        u.email,
        { ...u, readAt: now(), rev: u.rev + 1 },
        u.rev,
      ))
    )
      conflict();
    res.json({ ok: true });
  });
  api.use((req, res) =>
    res.status(404).json({ message: 'Endpoint not found.' }),
  );
  app.use(
    express.static(
      fileURLToPath(new URL('../../client/dist/', import.meta.url)),
    ),
  );
  app.use((err, req, res, next) => {
    if (err instanceof z.ZodError)
      return res
        .status(400)
        .json({
          message:
            'Check the following field: ' +
            (err.issues[0].path.join('.') || 'report details') +
            '.',
        });
    if (err instanceof multer.MulterError)
      return res
        .status(400)
        .json({ message: 'Attach up to three photos, each 5 MB or smaller.' });
    if (err.codeStatus)
      return res.status(err.codeStatus).json({ message: err.message });
    if (err.status === 400 || err.status === 413)
      return res.status(err.status).json({ message: 'Invalid request body.' });
    console.error('Request failed:', err.name);
    res
      .status(500)
      .json({ message: 'Unable to complete the request. Please retry.' });
  });
  return app;
}
