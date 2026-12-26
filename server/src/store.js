import 'dotenv/config';
import mongoose from 'mongoose';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';

// Both adapters use string IDs and compare-and-swap writes. Keep photo bytes
// separate so reading a feed never loads the attached images.
export async function openStore({
  uri = process.env.MONGO_URI,
  dir = '.data',
} = {}) {
  if (uri) {
    const db = await mongoose
      .createConnection(uri, { serverSelectionTimeoutMS: 8000 })
      .asPromise();
    const docs = db.model(
      'Record',
      new mongoose.Schema(
        {
          _id: String,
          bucket: { type: String, index: true },
          rev: Number,
          value: mongoose.Schema.Types.Mixed,
          expiresAt: { type: Date, expires: 0 },
        },
        { versionKey: false },
      ),
      'civicloop_records',
    );
    await docs.init();
    return {
      kind: 'MongoDB',
      async get(bucket, id) {
        return (await docs.findById(bucket + ':' + id).lean())?.value;
      },
      async all(bucket) {
        return (await docs.find({ bucket }).lean()).map((d) => d.value);
      },
      async put(bucket, id, value, previous) {
        const key = bucket + ':' + id;
        const doc = {
          bucket,
          value,
          rev: value.rev,
          expiresAt: bucket === 'sessions' ? new Date(value.until) : null,
        };
        if (previous === undefined) {
          try {
            await docs.create({ _id: key, ...doc });
            return true;
          } catch (e) {
            if (e.code === 11000) return false;
            throw e;
          }
        }
        return (
          (
            await docs.replaceOne(
              { _id: key, rev: previous },
              { _id: key, ...doc },
            )
          ).matchedCount === 1
        );
      },
      async remove(bucket, id) {
        await docs.deleteOne({ _id: bucket + ':' + id });
      },
      close: () => db.close(),
    };
  }
  await mkdir(dir, { recursive: true });
  const path = join(dir, 'store.json');
  let records = {};
  try {
    records = JSON.parse(await readFile(path, 'utf8'));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  // Demo mode is single-process. Serialize all writes and replace atomically.
  let queue = Promise.resolve();
  function change(fn) {
    const next = queue.then(async () => {
      const copy = { ...records };
      if (!fn(copy)) return false;
      for (const k of Object.keys(copy))
        if (k.startsWith('sessions:') && copy[k].until < Date.now())
          delete copy[k];
      const tmp = path + '.' + randomUUID();
      await writeFile(tmp, JSON.stringify(copy), { mode: 0o600 });
      await rename(tmp, path);
      records = copy;
      return true;
    });
    queue = next.catch(() => {});
    return next;
  }
  return {
    kind: 'Local demo',
    async get(bucket, id) {
      return structuredClone(records[bucket + ':' + id]);
    },
    async all(bucket) {
      return structuredClone(
        Object.entries(records)
          .filter(([k]) => k.startsWith(bucket + ':'))
          .map(([, v]) => v),
      );
    },
    put(bucket, id, value, previous) {
      return change((copy) => {
        const key = bucket + ':' + id;
        if (copy[key]?.rev !== previous) return false;
        copy[key] = structuredClone(value);
        return true;
      });
    },
    remove(bucket, id) {
      return change((copy) => delete copy[bucket + ':' + id]);
    },
    close: () => queue,
  };
}
