import { useRoom, useNow } from '../hooks.js';
import { fmt } from '../api.js';
import Board from '../components/Board.jsx';
import Podium from '../components/Podium.jsx';
/** Projector view: /screen/ROOMCODE */
export default function Screen() {
  const room = location.pathname.split('/')[2]?.toUpperCase();
  const { contest, lobby, board } = useRoom({ room });
  const now = useNow();
  if (!contest) return <main className="center"><p className="muted">Connecting…</p></main>;
  const joinUrl = `${location.origin}/?room=${contest.code}`;
  const ended = contest.state === 'ended' || (contest.endsAt && now >= contest.endsAt);
  if (contest.state === 'lobby') return (
    <main className="center screen">
      <h1 className="logo xl">Clash<span>of</span>Coders</h1>
      <p className="join-hint">Join at <b>{location.host}</b> with code</p>
      <div className="bigcode">{contest.code}</div>
      <div className="chips">{lobby.map((n) => <span key={n} className="chip">{n}</span>)}</div>
      <p className="muted">{lobby.length} joined</p>
    </main>);
  return (
    <main className="screen wrap">
      <header className="bar"><span className="logo">{contest.name}</span><span className={'timer xl' + (!ended && contest.endsAt - now < 300000 ? ' low' : '')}>{ended ? 'FINISHED' : fmt(contest.endsAt - now)}</span></header>
      {ended && board?.rows.length > 0 && <Podium rows={board.rows} />}
      <Board board={board && ended ? { ...board, frozen: false } : board} limit={ended ? 10 : 12} big />
    </main>);
}
