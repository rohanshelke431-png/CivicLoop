import { openStore } from './store.js';
import { createApp } from './app.js';
try {
  const store = await openStore();
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT || 4000);
  const server = createApp(store).listen(port, host, () =>
    console.log('CivicLoop · ' + store.kind + ' · http://' + host + ':' + port),
  );
  for (const signal of ['SIGINT', 'SIGTERM'])
    process.once(signal, () =>
      server.close(async () => {
        await store.close();
        process.exit(0);
      }),
    );
} catch {
  console.error(
    'Could not start CivicLoop. Check storage permissions or your MongoDB connection.',
  );
  process.exitCode = 1;
}
