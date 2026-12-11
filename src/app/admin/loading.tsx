export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="skel" style={{ width: 180, height: 28, marginBottom: 20 }} />
      <div className="grid stats">{Array.from({ length: 8 }, (_, i) => <div key={i} className="card skel" style={{ height: 84 }} />)}</div>
      <div className="card skel" style={{ height: 240 }} />
    </div>
  );
}
