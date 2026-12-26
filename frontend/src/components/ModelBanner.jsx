import { Link } from "react-router-dom";

/** Shown wherever analysis is attempted but there is no trained model. */
export default function ModelBanner({ status, error }) {
  if (error) return <div className="card border-warn/40 p-4 text-sm text-warn">Cannot reach the API to check model status.</div>;
  if (!status || status.ready) return null;
  const titles = { missing_weights: "No trained model is installed", load_error: "The model failed to load", not_loaded: "Model not loaded" };
  return (
    <div role="alert" className="card border-warn/40 bg-warn/5 p-4">
      <p className="font-medium text-warn">{titles[status.state] || "Model unavailable"}</p>
      <p className="mt-1 text-sm text-slate-300">{status.message}</p>
      <p className="mt-2 text-sm text-muted">
        Analysis stays disabled rather than returning placeholder results.{" "}
        <Link className="text-brand-soft underline" to="/settings">Model details</Link>
      </p>
    </div>
  );
}
