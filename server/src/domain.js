import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';

export const departments = [
  'Roads',
  'Water Supply',
  'Garbage',
  'Streetlights',
  'Drainage',
  'Other',
];
export const statuses = ['Reported', 'In Progress', 'Resolved'];
export const now = () => new Date().toISOString();
export function publicUser({ id, name, email, role, department, readAt }) {
  return { id, name, email, role, department, readAt };
}
export async function account(
  name,
  email,
  password,
  role = 'citizen',
  department = '',
) {
  return {
    id: randomUUID(),
    rev: 1,
    name,
    email,
    hash: await bcrypt.hash(password, 12),
    role,
    department,
    readAt: now(),
  };
}
export function report(fields, owner, images = [], createdAt = now()) {
  return {
    ...fields,
    _id: randomUUID(),
    owner,
    images,
    department: fields.category,
    assignee: null,
    rev: 1,
    createdAt,
    updatedAt: createdAt,
    status: 'Reported',
    comments: [],
    votes: [],
    history: [{ at: createdAt, label: 'Reported', by: 'Resident' }],
  };
}
export function canManage(user, issue) {
  return (
    user?.role === 'admin' ||
    (user?.role === 'officer' && user.department === issue.department)
  );
}
export function present(issue, user, full = false) {
  const { owner, votes, comments, history, assignee, ...data } = issue;
  return {
    ...data,
    assignee: assignee?.name,
    assignedToMe: !!user && assignee?.id === user.id,
    mine: owner === user?.id,
    upvotes: votes.length,
    voted: votes.includes(user?.id),
    commentCount: comments.length,
    canManage: canManage(user, issue),
    ...(full ? { comments, history } : {}),
  };
}
