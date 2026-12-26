import { openStore } from './store.js';
const email = process.argv[2]?.trim().toLowerCase();
if (!email) throw Error('Provide the email of a registered account.');
const store = await openStore();
try {
  const u = await store.get('users', email);
  if (!u) throw Error('No registered user with that email.');
  if (
    !(await store.put(
      'users',
      email,
      { ...u, role: 'admin', department: '', rev: u.rev + 1 },
      u.rev,
    ))
  )
    throw Error('Account changed. Retry.');
  console.log('Administrator role granted to ' + email);
} finally {
  await store.close();
}
