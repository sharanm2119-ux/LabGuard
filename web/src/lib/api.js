import { io } from 'socket.io-client';

const USER_KEY = 'labguard.user';

export function getUser() {
  try { return JSON.parse(localStorage.getItem(USER_KEY)) || null; } catch { return null; }
}
export function setUser(u) {
  try { u ? localStorage.setItem(USER_KEY, JSON.stringify(u)) : localStorage.removeItem(USER_KEY); } catch { /* private mode */ }
}

export async function api(path, { method = 'GET', body } = {}) {
  const user = getUser();
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(user ? { 'x-user-id': String(user.id) } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'The laptop server did not answer. Check that the phone is on the LabGuard hotspot.');
  return data;
}

let socket;
export function getSocket() {
  // Start with long-polling and upgrade to WebSocket when the network allows it, so phones
  // still get live alerts on networks or firewalls that block WebSockets.
  if (!socket) socket = io({ reconnectionDelayMax: 2000 });
  return socket;
}
