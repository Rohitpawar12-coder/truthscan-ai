export const VERDICTS = {
  real: { label: "Likely authentic", headline: "No manipulation detected", color: "text-real", bg: "bg-real/10", ring: "border-real/40", hex: "#34d399" },
  fake: { label: "Likely manipulated", headline: "Likely manipulated", color: "text-fake", bg: "bg-fake/10", ring: "border-fake/40", hex: "#f87171" },
  inconclusive: { label: "Inconclusive", headline: "The model is not sure", color: "text-warn", bg: "bg-warn/10", ring: "border-warn/40", hex: "#fbbf24" },
  no_face_detected: { label: "No face found", headline: "No face found", color: "text-muted", bg: "bg-raised", ring: "border-line", hex: "#8a9bbd" },
};
export const verdictOf = (v) => VERDICTS[v] || VERDICTS.no_face_detected;
export const pct = (x, d = 1) => (x == null ? "-" : `${(x * 100).toFixed(d)}%`);
export const fmtDate = (iso) => new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
export const fmtSize = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.ceil(b / 1024)} KB`);
export const boxColor = (p, thr) => (p >= thr ? "#f87171" : "#34d399");
