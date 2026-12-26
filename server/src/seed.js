import { randomBytes } from 'node:crypto';
import { openStore } from './store.js';
import { account, report } from './domain.js';

const examples = [
  [
    'Roads',
    'Pothole near the bus stop',
    'Ambegaon BK',
    18.455,
    73.84,
    'The road surface has broken up beside the bus shelter. Two-wheelers have to swerve into traffic.',
    0,
  ],
  [
    'Streetlights',
    'Streetlights out on the footpath',
    'Kothrud Depot',
    18.506,
    73.804,
    'The last three lights on the approach to the depot have been dark for two nights.',
    1,
  ],
  [
    'Water Supply',
    'Leaking water line beside the park',
    'Saras Baug',
    18.501,
    73.852,
    'Water is pooling along the pavement close to the entrance gate.',
    2,
  ],
  [
    'Garbage',
    'Overflowing bins near the market',
    'Market Yard',
    18.483,
    73.866,
    'The collection point is full and bags have spilled onto the footpath.',
    0,
  ],
  [
    'Drainage',
    'Blocked storm drain at the crossing',
    'Bibwewadi',
    18.47,
    73.865,
    'After the rain, water is collecting near the pedestrian crossing.',
    1,
  ],
  [
    'Roads',
    'Loose paving stones at the corner',
    'Deccan Gymkhana',
    18.515,
    73.841,
    'The paving stones are loose near the pedestrian signal on the corner.',
    2,
  ],
  [
    'Other',
    'Damaged bench in the garden',
    'Aundh',
    18.56,
    73.808,
    'A wooden slat on the bench near the walking track has broken.',
    0,
  ],
  [
    'Water Supply',
    'Low water pressure in the mornings',
    'Baner',
    18.56,
    73.781,
    'Residents are experiencing very low pressure between six and eight each morning.',
    1,
  ],
  [
    'Roads',
    'Faded zebra crossing near school',
    'Karve Nagar',
    18.49,
    73.82,
    'The road markings are hard to see during school pickup hours.',
    0,
  ],
];
const store = await openStore();
try {
  if ((await store.all('users')).length || (await store.all('issues')).length)
    throw Error(
      'Seed only works on an empty database. Existing data was left untouched.',
    );
  const pw = randomBytes(12).toString('base64url'),
    users = [];
  for (const [name, role] of [
    ['Asha', 'citizen'],
    ['Neel', 'officer'],
    ['Isha', 'admin'],
  ]) {
    const u = await account(
      name,
      role + '@example.test',
      pw,
      role,
      role === 'officer' ? 'Roads' : '',
    );
    await store.put('users', u.email, u);
    users.push(u);
  }
  for (const [
    n,
    [category, title, location, lat, lng, description, stage],
  ] of examples.entries()) {
    const date = (h) =>
      new Date(Date.now() - ((n + 1) * 24 - h) * 3600000).toISOString();
    const issue = report(
      { category, title, location, lat, lng, description },
      users[n % 2 ? 2 : 0].id,
      [],
      date(0),
    );
    if (stage >= 1)
      issue.history.push({ label: 'In Progress', by: 'Isha', at: date(6) });
    if (stage === 2)
      issue.history.push({ label: 'Resolved', by: 'Isha', at: date(14) });
    issue.status = issue.history.at(-1).label;
    issue.updatedAt = issue.history.at(-1).at;
    if (n % 3 === 0) issue.votes = [users[1].id, users[2].id];
    await store.put('issues', issue._id, issue);
  }
  console.log(
    'Demo only. Sign in as citizen@example.test, officer@example.test (Roads) or admin@example.test.\nShared temporary password: ' +
      pw,
  );
} finally {
  await store.close();
}
