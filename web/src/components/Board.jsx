import { useRef, useLayoutEffect } from 'react';
/** Leaderboard with FLIP row-move animation. */
export default function Board({ board, me, limit, big }) {
  const refs = useRef(new Map()), prev = useRef(new Map());
  useLayoutEffect(() => {
    for (const [id, el] of refs.current) {
      const old = prev.current.get(id), top = el.offsetTop;
      if (old !== undefined && old !== top) { el.animate([{ transform: `translateY(${old - top}px)` }, { transform: 'none' }], { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
      prev.current.set(id, top);
    }
  });
  if (!board) return <p className="muted">Loading…</p>;
  const rows = limit ? board.rows.slice(0, limit) : board.rows;
  return (
    <div className={'board' + (big ? ' big' : '')}>
      {board.frozen && !board.admin && <div className="frozen">Leaderboard frozen, final standings at the end</div>}
      <div className="brow head"><span>#</span><span>Player</span><span className="dots">{board.probs.map((_, i) => <i key={i}>{i + 1}</i>)}</span><span>Pts</span><span>Time</span></div>
      <div className="blist">
        {rows.map((r) => (
          <div key={r.id} ref={(el) => (el ? refs.current.set(r.id, el) : refs.current.delete(r.id))} className={'brow' + (r.name === me ? ' me' : '') + (r.rank <= 3 ? ' top' + r.rank : '')}>
            <span className="rank">{r.rank}</span>
            <span className="name">{r.name}</span>
            <span className="dots">{board.probs.map((p) => { const c = r.probs[p]; return <i key={p} className={c?.solved ? 'ok' : c?.best > 0 ? 'part' : c?.tried ? 'bad' : ''} title={c ? `${Math.round(c.best * 100)}%` : ''} />; })}</span>
            <span className="pts">{r.points}</span>
            <span className="pen">{r.penalty ? r.penalty.toFixed(0) + 'm' : '–'}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
