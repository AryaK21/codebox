import { useEffect, useState, useCallback } from 'react';
import { api } from '../api.js';
import { useRoom, useNow } from '../hooks.js';
import { fmt } from '../api.js';
import Board from '../components/Board.jsx';

export default function Admin() {
  const [pw, setPw] = useState(sessionStorage.getItem('admin') || ''); const [ok, setOk] = useState(false); const [err, setErr] = useState('');
  const login = async (e) => { e?.preventDefault(); sessionStorage.setItem('admin', pw); try { await api('GET', '/api/admin/problems', null, true); setOk(true); setErr(''); } catch (x) { setErr(x.message); } };
  useEffect(() => { if (pw) login(); }, []);
  if (!ok) return <main className="center"><h1 className="logo">Host login</h1><form className="card join" onSubmit={login}><input type="password" placeholder="Admin password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />{err && <p className="err">{err}</p>}<button className="btn big">Enter</button></form></main>;
  const room = new URLSearchParams(location.search).get('room');
  return room ? <Control room={room} /> : <Setup />;
}

function Setup() {
  const [list, setList] = useState([]); const [probs, setProbs] = useState([]); const [pick, setPick] = useState([]); const [name, setName] = useState('Clash of Coders'); const [mins, setMins] = useState(30); const [err, setErr] = useState('');
  const load = useCallback(() => api('GET', '/api/admin/contests', null, true).then(setList), []);
  useEffect(() => { api('GET', '/api/admin/problems', null, true).then((p) => {
    const order = { easy: 0, medium: 1, hard: 2 }; p.sort((a, b) => order[a.difficulty] - order[b.difficulty] || a.points - b.points); setProbs(p);
    const by = (d) => p.filter((x) => x.difficulty === d); // default mix: 1 easy, 2 medium, 2 hard
    setPick([...by('easy').slice(0, 1), ...by('medium').slice(0, 2), ...by('hard').slice(0, 2)].map((x) => x.slug));
  }); load(); }, []);
  const create = async () => { try { const c = await api('POST', '/api/admin/contests', { name, durationMin: +mins, problems: probs.map((x) => x.slug).filter((x) => pick.includes(x)) }, true); location.href = '/admin?room=' + c.code; } catch (e) { setErr(e.message); } };
  return (
    <main className="wrap">
      <h1 className="logo sm">Host console</h1>
      <div className="card form">
        <label>Contest name<input value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label>Duration (minutes)<input type="number" min="1" value={mins} onChange={(e) => setMins(e.target.value)} /></label>
        <fieldset><legend>Problems ({pick.length} selected, tab order = list order)</legend>{probs.map((p) => <label key={p.slug} className="check"><input type="checkbox" checked={pick.includes(p.slug)} onChange={(e) => setPick(e.target.checked ? [...pick, p.slug] : pick.filter((s) => s !== p.slug))} />{p.title} <small className={'diff ' + p.difficulty}>{p.difficulty} · {p.points}</small></label>)}</fieldset>
        {err && <p className="err">{err}</p>}<button className="btn go" onClick={create}>Create room</button>
      </div>
      <h2>Existing rooms</h2>
      {list.map((c) => <a key={c.code} className="card row" href={'/admin?room=' + c.code}><b className="roomcode">{c.code}</b><span>{c.name}</span><span className="muted">{c.state} · {c.players} players</span></a>)}
    </main>);
}

function Control({ room }) {
  const pw = sessionStorage.getItem('admin');
  const { contest, lobby, board } = useRoom({ room, admin: pw });
  const now = useNow(); const [err, setErr] = useState('');
  const act = (a, body) => api('POST', `/api/admin/contests/${room}/${a}`, body || {}, true).catch((e) => setErr(e.message));
  const kick = (name) => confirm(`Remove ${name}?`) && api('POST', `/api/admin/contests/${room}/kick`, { name }, true);
  const csv = async () => { const r = await fetch(`/api/admin/contests/${room}/export.csv`, { headers: { 'x-admin': pw } }); const b = await r.blob(); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = room + '.csv'; a.click(); };
  if (!contest) return <main className="center"><p className="muted">Connecting…</p></main>;
  const running = contest.state === 'running' && now < contest.endsAt;
  return (
    <main className="wrap">
      <header className="bar"><span className="logo sm">{contest.name} · <b className="roomcode">{room}</b></span><span className={'timer' + (running && contest.endsAt - now < 300000 ? ' low' : '')}>{contest.state === 'lobby' ? `${contest.durationMin}:00` : running ? fmt(contest.endsAt - now) : 'ENDED'}</span></header>
      <div className="ctl">
        {contest.state === 'lobby' && <button className="btn go big" onClick={() => act('start')}>Start contest ({lobby.length} joined)</button>}
        {running && <><button className="btn" onClick={() => act('extend', { minutes: 5 })}>+5 min</button><button className={'btn' + (contest.frozen ? ' go' : '')} onClick={() => act('freeze')}>{contest.frozen ? 'Unfreeze board' : 'Freeze board'}</button><button className="btn danger" onClick={() => confirm('End the contest now?') && act('end')}>End now</button></>}
        <a className="btn ghost" href={'/screen/' + room} target="_blank">Open big screen</a>
        <button className="btn ghost" onClick={csv}>Export CSV</button>
        {err && <span className="err">{err}</span>}
      </div>
      <div className="two">
        <div><h2>Live leaderboard {contest.frozen && <small className="warn">(players see frozen)</small>}</h2><Board board={board} /></div>
        <div><h2>Players ({lobby.length})</h2><div className="chips">{lobby.map((n) => <span key={n} className="chip kick" onClick={() => kick(n)} title="Click to remove">{n}</span>)}</div></div>
      </div>
    </main>);
}
