import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import ScoreScale from "./ScoreScale.jsx";
import VerdictBadge from "./VerdictBadge.jsx";
import { boxColor, fmtDate, pct, verdictOf } from "../lib/verdict.js";

const EXPLAIN = {
  real: "The model found no signs of face manipulation. This lowers the likelihood of tampering but does not guarantee authenticity.",
  fake: "The model found patterns it associates with manipulated faces. Treat this as a reason to investigate further, not as proof.",
  inconclusive: "The score falls close to the decision threshold, so the model cannot separate the two outcomes reliably. Try a higher-quality source.",
  no_face_detected: "Analysis needs a visible, mostly frontal face. Nothing was scored.",
};

function Stat({ label, value }) {
  return (
    <div className="rounded-md border border-line bg-navy/60 p-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="num mt-1 text-lg text-white">{value}</dd>
    </div>
  );
}

function Preview({ analysis, previewUrl }) {
  const r = analysis.result;
  if (!previewUrl) return null;
  const isVideo = analysis.media_type === "video";
  return (
    <div className="relative inline-block max-w-full overflow-hidden rounded-lg border border-line bg-black">
      {isVideo ? <video src={previewUrl} controls className="max-h-[420px] max-w-full" /> :
        <>
          <img src={previewUrl} alt="Analysed upload" className="block max-h-[480px] max-w-full" />
          {(r.faces || []).map((f, i) => (
            <div key={i} className="absolute border-2" style={{
              left: `${(f.box[0] / r.media.width) * 100}%`, top: `${(f.box[1] / r.media.height) * 100}%`,
              width: `${(f.box[2] / r.media.width) * 100}%`, height: `${(f.box[3] / r.media.height) * 100}%`,
              borderColor: boxColor(f.fake_probability, r.threshold),
            }}>
              <span className="num absolute -top-6 left-0 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">{pct(f.fake_probability, 0)}</span>
            </div>
          ))}
        </>}
    </div>
  );
}

function Timeline({ r }) {
  const data = r.frames.map((f) => ({ t: f.timestamp_s ?? f.index, p: f.fake_probability }));
  const lo = Math.max(0, r.threshold - r.inconclusive_band), hi = Math.min(1, r.threshold + r.inconclusive_band);
  return (
    <div className="card p-4">
      <h3 className="text-sm font-medium text-white">Score across the video</h3>
      <p className="mb-3 text-xs text-muted">Each point is one sampled frame (highest-scoring face). Gaps are frames where no face was found.</p>
      <div className="h-56" role="img" aria-label="Line chart of manipulation score per sampled frame">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
            <CartesianGrid stroke="#1b2b4d" strokeDasharray="3 3" />
            <ReferenceArea y1={lo} y2={hi} fill="#fbbf24" fillOpacity={0.08} />
            <XAxis dataKey="t" tick={{ fill: "#8a9bbd", fontSize: 11 }} unit={r.media.fps ? "s" : ""} stroke="#1b2b4d" />
            <YAxis domain={[0, 1]} tick={{ fill: "#8a9bbd", fontSize: 11 }} stroke="#1b2b4d" />
            <ReferenceLine y={r.threshold} stroke="#cbd5e1" strokeDasharray="4 4" />
            <Tooltip contentStyle={{ background: "#0b1630", border: "1px solid #1b2b4d", borderRadius: 6 }}
              formatter={(v) => [v == null ? "no face" : v.toFixed(3), "Score"]} labelFormatter={(l) => `Time ${l}`} />
            <Line type="monotone" dataKey="p" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2.5 }} connectNulls={false} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function ReportView({ analysis, previewUrl }) {
  const r = analysis.result;
  const v = verdictOf(analysis.verdict);
  const isVideo = analysis.media_type === "video";
  const model = r.model || {};

  return (
    <div className="space-y-5">
      <section className={`card border ${v.ring} p-5`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm text-muted">{analysis.filename}</p>
            <h2 className={`mt-1 text-2xl font-semibold ${v.color}`}>{v.headline}</h2>
          </div>
          <VerdictBadge verdict={analysis.verdict} />
        </div>
        <p className="mt-3 max-w-2xl text-sm text-slate-300">{EXPLAIN[analysis.verdict]}</p>
        {analysis.fake_probability != null && (
          <div className="mt-5 max-w-2xl">
            <ScoreScale score={analysis.fake_probability} threshold={analysis.threshold ?? 0.5} band={r.inconclusive_band} />
          </div>
        )}
      </section>

      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label={isVideo ? "Mean score" : "Highest face score"} value={analysis.fake_probability == null ? "-" : analysis.fake_probability.toFixed(3)} />
        <Stat label="Confidence in verdict" value={pct(analysis.confidence)} />
        <Stat label="Faces analysed" value={analysis.faces_analyzed} />
        <Stat label={isVideo ? "Frames sampled" : "Processing time"} value={isVideo ? analysis.frames_analyzed : `${(analysis.duration_ms / 1000).toFixed(1)} s`} />
        {isVideo && <>
          <Stat label="Suspicious frames" value={`${analysis.suspicious_frames} of ${r.frames_with_faces}`} />
          <Stat label="Peak frame score" value={r.max_frame_probability == null ? "-" : r.max_frame_probability.toFixed(3)} />
          <Stat label="Duration" value={r.media.duration_s ? `${r.media.duration_s}s` : "-"} />
          <Stat label="Processing time" value={`${(analysis.duration_ms / 1000).toFixed(1)} s`} />
        </>}
      </dl>

      {previewUrl && <Preview analysis={analysis} previewUrl={previewUrl} />}

      {!isVideo && r.faces?.length > 0 && (
        <section className="card p-4">
          <h3 className="mb-3 text-sm font-medium text-white">Faces found</h3>
          <div className="flex flex-wrap gap-4">
            {r.faces.map((f, i) => (
              <figure key={i} className="w-32">
                <img src={f.thumbnail} alt={`Face ${i + 1}`} className="h-32 w-32 rounded-md border-2 object-cover" style={{ borderColor: boxColor(f.fake_probability, r.threshold) }} />
                <figcaption className="num mt-1 text-xs text-muted">Face {i + 1}: {f.fake_probability.toFixed(3)}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {isVideo && r.frames?.length > 0 && <Timeline r={r} />}

      {isVideo && r.suspicious_samples?.length > 0 && (
        <section className="card p-4">
          <h3 className="mb-3 text-sm font-medium text-white">Most suspicious frames</h3>
          <div className="flex flex-wrap gap-4">
            {r.suspicious_samples.map((s, i) => (
              <figure key={i} className="w-32">
                <img src={s.thumbnail} alt={`Suspicious frame at ${s.timestamp_s}s`} className="h-32 w-32 rounded-md border-2 border-fake object-cover" />
                <figcaption className="num mt-1 text-xs text-muted">{s.timestamp_s != null ? `${s.timestamp_s}s` : `frame ${s.frame_index}`}: {s.fake_probability.toFixed(3)}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="card p-4 text-sm">
        <h3 className="mb-2 font-medium text-white">About this result</h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-300">
          {(r.notes || []).map((n, i) => <li key={i}>{n}</li>)}
        </ul>
        <p className="mt-3 text-xs text-muted">
          Model {model.version || "unversioned"} ({model.architecture}). Analysed {fmtDate(analysis.created_at)}.
          Uploaded files are deleted after analysis; only scores and face thumbnails are kept in your history.
        </p>
      </section>
    </div>
  );
}
