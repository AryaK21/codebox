import '../monaco.js';
import { useEffect, useRef, useState } from 'react';
import Editor from '@monaco-editor/react';
import { api, store, clock, fmt } from '../api.js';
import { useRoom, useNow } from '../hooks.js';
import Board from '../components/Board.jsx';
import Podium from '../components/Podium.jsx';

const STARTER = '#include <stdio.h>\n\nint main(void) {\n    \n    return 0;\n}\n';
const COLOR = { AC: 'ok', WA: 'bad', CE: 'warn', TLE: 'warn', RE: 'bad', MLE: 'warn', OLE: 'warn', IE: 'warn', JUDGING: 'muted' };

export default function Play() {
  const token = store.token, room = localStorage.getItem('room'), me = localStorage.getItem('name');
  if (!token || !room) { location.href = '/'; return null; }
  const { contest, lobby, board, verdicts } = useRoom({ token, room });
  const now = useNow();
  if (!contest) return <main className="center"><p className="muted">Connecting…</p></main>;
  if (contest.state === 'lobby') return <Lobby contest={contest} lobby={lobby} me={me} />;
  const ended = contest.state === 'ended' || now >= contest.endsAt;
  if (ended) return <Ended board={board} me={me} />;
  return <Contest contest={contest} board={board} verdicts={verdicts} me={me} left={contest.endsAt - now} />;
}

function Lobby({ contest, lobby, me }) {
  return (
    <main className="center">
      <h1 className="logo">{contest.name}</h1>
      <p className="muted">Room <b className="roomcode">{contest.code}</b> · {contest.durationMin} minutes · 5 problems · C only</p>
      <h2>You're in, {me}. Waiting for the host to start…</h2>
      <div className="chips">{lobby.map((n) => <span key={n} className={'chip' + (n === me ? ' me' : '')}>{n}</span>)}</div>
      <p className="muted">{lobby.length} player{lobby.length === 1 ? '' : 's'} joined</p>
    </main>
  );
}

function Ended({ board, me }) {
  return (
    <main className="wrap">
      <h1 className="logo sm">Contest over</h1>
      {board && board.rows.length > 0 && <Podium rows={board.rows} />}
      <Board board={{ ...board, frozen: false }} me={me} />
    </main>
  );
}

function Contest({ contest, board, verdicts, me, left }) {
  const [probs, setProbs] = useState([]); const [cur, setCur] = useState(0);
  const [codes, setCodes] = useState({}); const [out, setOut] = useState(null); const [busy, setBusy] = useState('');
  const [tab, setTab] = useState('problem'); const [toast, setToast] = useState(''); const saveT = useRef();
  useEffect(() => { api('GET', '/api/problems').then((r) => { setProbs(r.problems); setCodes(Object.fromEntries(r.problems.map((p) => [p.slug, r.drafts[p.slug] ?? localStorage.getItem('draft:' + p.slug) ?? STARTER]))); }).catch((e) => e.status === 401 && (localStorage.clear(), (location.href = '/'))); }, []);
  const p = probs[cur]; const code = p ? codes[p.slug] : '';
  const onChange = (v) => {
    setCodes((c) => ({ ...c, [p.slug]: v })); localStorage.setItem('draft:' + p.slug, v);
    clearTimeout(saveT.current); saveT.current = setTimeout(() => api('PUT', '/api/draft', { problem: p.slug, code: v }).catch(() => {}), 1500);
  };
  const say = (m) => { setToast(m); setTimeout(() => setToast(''), 3500); };
  const run = async () => { setBusy('run'); setOut(null); try { setOut({ kind: 'run', ...(await api('POST', '/api/run', { problem: p.slug, code })) }); } catch (e) { say(e.message); } setBusy(''); };
  const submit = async () => { setBusy('submit'); try { await api('POST', '/api/submit', { problem: p.slug, code }); setOut({ kind: 'submit', verdict: 'JUDGING' }); setTab('result'); } catch (e) { say(e.message); setBusy(''); } };
  const last = verdicts[0];
  useEffect(() => { if (last) { setOut({ kind: 'submit', ...last }); setBusy(''); } }, [last?.id]);
  const mine = board?.rows.find((r) => r.name === me);
  const solvedMap = mine?.probs || {};

  return (
    <div className="contest">
      <header className="bar">
        <span className="logo sm">Clash<span>of</span>Coders</span>
        <div className="tabs">{probs.map((q, i) => <button key={q.slug} className={'ptab' + (i === cur ? ' on' : '') + (solvedMap[q.slug]?.solved ? ' done' : '')} onClick={() => { setCur(i); setOut(null); }}>{i + 1}</button>)}</div>
        <span className="who">{me}{mine && <b> #{mine.rank} · {mine.points}pts</b>}</span>
        <span className={'timer' + (left < 300000 ? ' low' : '')}>{fmt(left)}</span>
      </header>
      {contest.frozen && <div className="frozen">Leaderboard frozen</div>}
      <div className="panes">
        <section className="left">
          <div className="seg">{['problem', 'result', 'board'].map((t) => <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'board' ? 'Leaderboard' : t === 'result' ? 'Result' : 'Problem'}</button>)}</div>
          {tab === 'problem' && p && (
            <div className="prob"><h2>{p.title} <small className={'diff ' + p.difficulty}>{p.difficulty} · {p.points} pts</small></h2><Md text={p.statement} />
              {p.samples.map((s, i) => <div key={i} className="sample"><div><label>Sample {i + 1} input</label><pre>{s.input}</pre></div><div><label>Output</label><pre>{s.output}</pre></div></div>)}</div>)}
          {tab === 'result' && <Result out={out} />}
          {tab === 'board' && <Board board={board} me={me} />}
        </section>
        <section className="right">
          <Editor height="100%" language="c" theme="vs-dark" value={code} onChange={onChange} options={{ fontSize: 15, minimap: { enabled: false }, tabSize: 4, scrollBeyondLastLine: false, automaticLayout: true, contextmenu: false }} />
          <div className="actions">
            {toast && <span className="err">{toast}</span>}
            <button className="btn ghost" onClick={() => onChange(STARTER)}>Reset</button>
            <button className="btn" disabled={!!busy || !p} onClick={() => { setTab('result'); run(); }}>{busy === 'run' ? 'Running…' : 'Run samples'}</button>
            <button className="btn go" disabled={!!busy || !p} onClick={submit}>{busy === 'submit' ? 'Judging…' : 'Submit'}</button>
          </div>
        </section>
      </div>
    </div>
  );
}

function Md({ text }) {
  const html = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/\n\n/g, '<br><br>');
  return <p className="md" dangerouslySetInnerHTML={{ __html: html }} />;
}

function Result({ out }) {
  if (!out) return <p className="muted pad">Run your code on the samples, or submit to judge all hidden tests.</p>;
  return (
    <div className="pad">
      <h2 className={COLOR[out.verdict]}>{out.verdict === 'JUDGING' ? 'Judging…' : out.verdict}{out.kind === 'submit' && out.total ? ` · ${out.passed}/${out.total} tests` : ''}{out.ms ? ` · ${out.ms}ms` : ''}</h2>
      {out.verdict === 'AC' && out.kind === 'submit' && <p className="ok">Solved! Points added to the leaderboard.</p>}
      {out.log && <pre className="log">{out.log}</pre>}
      {out.results?.map((r, i) => <div key={i} className="case"><b className={COLOR[r.verdict]}>Sample {i + 1}: {r.verdict}</b>{r.verdict === 'WA' && <div className="sample"><div><label>Your output</label><pre>{r.out}</pre></div><div><label>Expected</label><pre>{r.expected}</pre></div></div>}</div>)}
      {out.kind === 'submit' && out.verdict !== 'AC' && out.verdict !== 'JUDGING' && !out.log && <p className="muted">Hidden test details are not shown.</p>}
    </div>
  );
}
