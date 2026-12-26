import { pct } from "../lib/verdict.js";

export default function ModelCard({ status }) {
  if (!status) return <p className="text-sm text-muted">Loading model status...</p>;
  const m = status.training_metrics;
  const rows = [
    ["State", status.ready ? "Ready" : status.state.replace("_", " ")],
    ["Architecture", status.architecture],
    ["Version", status.version || "-"],
    ["Trained", status.trained_at ? new Date(status.trained_at).toLocaleDateString() : "-"],
    ["Decision threshold", status.threshold != null ? status.threshold.toFixed(2) : "-"],
    ["Device", status.device || "-"],
  ];
  return (
    <div className="space-y-4">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {rows.map(([k, v]) => <div key={k}><dt className="text-xs text-muted">{k}</dt><dd className="num text-sm text-white">{v}</dd></div>)}
      </dl>
      {!status.ready && <p className="text-sm text-warn">{status.message}</p>}
      {m && (
        <div>
          <h3 className="mb-2 text-sm font-medium text-white">Held-out test results recorded at training time</h3>
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[["Accuracy", m.accuracy], ["Precision", m.precision], ["Recall", m.recall], ["F1", m.f1], ["ROC-AUC", m.roc_auc]].map(([k, v]) => (
              <div key={k} className="rounded-md border border-line bg-navy/60 p-3"><dt className="text-xs text-muted">{k}</dt><dd className="num text-lg text-white">{pct(v)}</dd></div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted">Measured on {m.n} images from the same dataset the model was trained on. Expect lower accuracy on other sources.</p>
        </div>
      )}
    </div>
  );
}
