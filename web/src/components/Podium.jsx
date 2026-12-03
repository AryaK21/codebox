export default function Podium({ rows }) {
  const top = rows.slice(0, 3); const order = [top[1], top[0], top[2]];
  return (
    <div className="podium">
      {order.map((r, i) => r && (
        <div key={r.id} className={'pod p' + r.rank} style={{ animationDelay: (i === 1 ? 1.6 : i === 0 ? 0.8 : 0) + 's' }}>
          <div className="pname">{r.name}</div><div className="ppts">{r.points} pts</div><div className="pbar">{r.rank}</div>
        </div>
      ))}
    </div>
  );
}
