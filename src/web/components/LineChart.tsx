import { useI18n } from '../i18n/LanguageContext';

interface Point {
  label: string;
  value: number;
}

interface LineChartProps {
  points: Point[];
  /** Describes the curve for screen readers, e.g. "1RM estimé". */
  title: string;
  format?: (value: number) => string;
}

const WIDTH = 320;
const HEIGHT = 140;
const PADDING = { top: 16, right: 12, bottom: 22, left: 12 };

/** A simple curve drawn in SVG: no chart library needed for a few dozen points. */
export function LineChart({ points, title, format = String }: LineChartProps) {
  const { t } = useI18n();
  if (points.length === 0) return null;

  const values = points.map(p => p.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const x = (index: number) =>
    points.length === 1 ? WIDTH / 2 : PADDING.left + (index / (points.length - 1)) * (WIDTH - PADDING.left - PADDING.right);
  const y = (value: number) => PADDING.top + (1 - (value - min) / range) * (HEIGHT - PADDING.top - PADDING.bottom);
  const path = points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
  const last = points.at(-1)!;

  return (
    <figure>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="w-full" role="img" aria-label={t.chart.summary(title, format(points[0]!.value), format(last.value))}>
        <line x1={0} x2={WIDTH} y1={y(max)} y2={y(max)} className="stroke-line" strokeDasharray="4 4" />
        <line x1={0} x2={WIDTH} y1={y(min)} y2={y(min)} className="stroke-line" strokeDasharray="4 4" />
        <polyline points={path} fill="none" className="stroke-accent" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <circle key={i} cx={x(i)} cy={y(p.value)} r={3.5} className="fill-accent" />)}
        <text x={PADDING.left} y={HEIGHT - 6} className="fill-muted text-[11px]">{points[0]!.label}</text>
        <text x={WIDTH - PADDING.right} y={HEIGHT - 6} textAnchor="end" className="fill-muted text-[11px]">{last.label}</text>
      </svg>
      <figcaption className="flex justify-between text-xs text-muted">
        <span>{t.chart.min(format(min))}</span>
        <span>{t.chart.max(format(max))}</span>
      </figcaption>
    </figure>
  );
}
