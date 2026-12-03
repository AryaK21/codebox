import { useState } from 'react';
import { api } from '../api.js';
export default function Join() {
  const [code, setCode] = useState(new URLSearchParams(location.search).get('room') || '');
  const [name, setName] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async (e) => {
    e.preventDefault(); setBusy(true); setErr('');
    try { const r = await api('POST', '/api/join', { code: code.trim(), name }); localStorage.setItem('token', r.token); localStorage.setItem('room', r.contest.code); localStorage.setItem('name', r.name); location.href = '/play'; }
    catch (x) { setErr(x.message); setBusy(false); }
  };
  const resume = localStorage.getItem('token');
  return (
    <main className="center">
      <h1 className="logo">Clash<span>of</span>Coders</h1>
      <form className="card join" onSubmit={go}>
        <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ROOM CODE" maxLength={8} autoFocus className="code" />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" maxLength={24} />
        {err && <p className="err">{err}</p>}
        <button className="btn big" disabled={busy || !code || name.trim().length < 2}>Enter</button>
        {resume && <a className="muted" href="/play">Rejoin as {localStorage.getItem('name')}</a>}
      </form>
    </main>
  );
}
