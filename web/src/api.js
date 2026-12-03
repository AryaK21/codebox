import { io } from 'socket.io-client';
export const store = { get token() { return localStorage.getItem('token'); }, get admin() { return sessionStorage.getItem('admin'); } };
export async function api(method, url, body, admin = false) {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json', ...(admin ? { 'x-admin': store.admin || '' } : { 'x-token': store.token || '' }) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: r.status });
  return data;
}
export const connect = (auth) => io({ auth, transports: ['websocket', 'polling'] });
/** server-clock offset so every client countdown agrees */
export const clock = { offset: 0, set(serverNow) { this.offset = serverNow - Date.now(); }, now() { return Date.now() + this.offset; } };
export const fmt = (ms) => { ms = Math.max(0, ms); const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
