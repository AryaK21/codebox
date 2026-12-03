import { useEffect, useState } from 'react';
import { connect, clock } from './api.js';
/** live room state: contest state, lobby names, leaderboard */
export function useRoom(auth) {
  const [s, setS] = useState({ contest: null, lobby: [], board: null, sock: null, verdicts: [] });
  useEffect(() => {
    const sock = connect(auth);
    sock.on('state', (c) => { clock.set(c.serverNow); setS((p) => ({ ...p, contest: c })); });
    sock.on('lobby', (lobby) => setS((p) => ({ ...p, lobby })));
    sock.on('board', (board) => setS((p) => ({ ...p, board })));
    sock.on('verdict', (v) => setS((p) => ({ ...p, verdicts: [v, ...p.verdicts] })));
    setS((p) => ({ ...p, sock }));
    return () => sock.close();
  }, [auth.room, auth.token, auth.admin]);
  return s;
}
export function useNow(interval = 250) {
  const [, f] = useState(0);
  useEffect(() => { const t = setInterval(() => f((x) => x + 1), interval); return () => clearInterval(t); }, [interval]);
  return clock.now();
}
