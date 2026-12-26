import { pct } from "../lib/verdict.js";

/**
 * The model score on a 0-1 scale. Shows the decision threshold and the inconclusive band,
 * so the reader sees how close the result is to the line - not only a label.
 */
export default function ScoreScale({ score, threshold = 0.5, band = 0.1, sample = false, compact = false }) {
  const clamp = (v) => Math.min(1, Math.max(0, v)) * 100;
  const lo = clamp(threshold - band), hi = clamp(threshold + band);
  return (
    <div className={compact ? "" : "py-1"}>
      <div className="relative h-3 rounded-full bg-navy ring-1 ring-line">
        <div className="absolute inset-y-0 left-0 rounded-l-full bg-real/25" style={{ width: `${lo}%` }} />
        <div className="absolute inset-y-0 bg-warn/20" style={{ left: `${lo}%`, width: `${hi - lo}%` }} />
        <div className="absolute inset-y-0 right-0 rounded-r-full bg-fake/25" style={{ width: `${100 - hi}%` }} />
        <div className="absolute -top-1 h-5 w-px bg-slate-300" style={{ left: `${clamp(threshold)}%` }} title={`Threshold ${threshold.toFixed(2)}`} />
        {score != null && (
          <div className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-brand shadow"
            style={{ left: `${clamp(score)}%` }} role="img" aria-label={`Score ${pct(score)}`} />
        )}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted">
        <span>Authentic</span>
        <span className="num">threshold {threshold.toFixed(2)}</span>
        <span>Manipulated</span>
      </div>
      {sample && <p className="mt-2 text-xs text-muted">Illustration with sample values. Not a real analysis.</p>}
    </div>
  );
}
