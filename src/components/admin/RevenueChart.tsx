import { gbp } from "@/lib/format";

// Server-rendered SVG bar chart (no client JS needed).
export function RevenueChart({ data }: { data: { day: string; pence: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.pence));
  const W = 640, H = 180, gap = data.length > 45 ? 1 : 3, bw = Math.max(2, (W - gap * (data.length - 1)) / data.length);
  const total = data.reduce((a, d) => a + d.pence, 0);
  return (
    <figure className="chart">
      <svg viewBox={`0 0 ${W} ${H + 2}`} role="img" aria-label={`Daily sales, total ${gbp(total)}`} preserveAspectRatio="none">
        {data.map((d, i) => {
          const h = Math.round((d.pence / max) * H);
          return (
            <rect key={d.day} x={i * (bw + gap)} y={H - h} width={bw} height={Math.max(h, d.pence ? 1 : 0)} className="bar">
              <title>{`${d.day}: ${gbp(d.pence)}`}</title>
            </rect>
          );
        })}
        <line x1="0" x2={W} y1={H} y2={H} className="axis" />
      </svg>
      <figcaption className="mu row between"><span>{data[0]?.day}</span><span>Peak day: {gbp(total === 0 ? 0 : max)}</span><span>{data[data.length - 1]?.day}</span></figcaption>
    </figure>
  );
}
