export default function Loading() {
  return (
    <div aria-busy="true" aria-live="polite">
      <div className="skel" style={{ width: 160, height: 28, marginBottom: 18 }} />
      <div className="card skel" style={{ height: 56 }} />
      {Array.from({ length: 6 }, (_, i) => <div key={i} className="card skel" style={{ height: 58, marginBottom: 8 }} />)}
    </div>
  );
}
