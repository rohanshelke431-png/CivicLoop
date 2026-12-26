export async function api(path, method = 'GET', data) {
  const form = data instanceof FormData;
  const res = await fetch('/api/v1' + path, {
    method,
    headers: {
      'X-CivicLoop': '1',
      ...(data && !form ? { 'Content-Type': 'application/json' } : {}),
    },
    body: form ? data : JSON.stringify(data),
  });
  const result = await res
    .json()
    .catch(() => ({
      message: 'Server unavailable. Check the API connection.',
    }));
  if (!res.ok) throw Error(result.message || 'Request failed.');
  return result;
}
export const date = (value) =>
  new Date(value).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
export const stages = ['Reported', 'In Progress', 'Resolved'];
