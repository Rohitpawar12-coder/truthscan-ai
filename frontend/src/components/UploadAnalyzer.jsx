import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errorMessage, isModelNotReady } from "../api/client.js";
import { useModelStatus } from "../hooks.js";
import Dropzone from "./Dropzone.jsx";
import ModelBanner from "./ModelBanner.jsx";
import ReportView from "./ReportView.jsx";

export default function UploadAnalyzer({ endpoint, accept, maxMb, hint, kind }) {
  const { status, error: statusError } = useModelStatus();
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [phase, setPhase] = useState("idle"); // idle | uploading | analysing
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [modelDown, setModelDown] = useState(false);

  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  const choose = (f) => {
    setFile(f); setResult(null); setError("");
    setPreviewUrl(f ? URL.createObjectURL(f) : null);
  };

  const run = async () => {
    setError(""); setResult(null); setPhase("uploading"); setProgress(0);
    const form = new FormData();
    form.append("file", file);
    try {
      const { data } = await api.post(endpoint, form, {
        onUploadProgress: (e) => {
          const p = e.total ? e.loaded / e.total : 0;
          setProgress(p);
          if (p >= 1) setPhase("analysing");
        },
      });
      setResult(data);
    } catch (err) {
      if (isModelNotReady(err)) setModelDown(true);
      setError(errorMessage(err));
    } finally {
      setPhase("idle");
    }
  };

  const blocked = (status && !status.ready) || modelDown;
  const busy = phase !== "idle";

  return (
    <div className="space-y-5">
      <ModelBanner status={status} error={statusError} />
      <div className="card space-y-4 p-5">
        <Dropzone accept={accept} maxMb={maxMb} file={file} onFile={choose} hint={hint} disabled={busy} />
        <div className="flex flex-wrap items-center gap-3">
          <button className="btn-primary" disabled={!file || busy || blocked} onClick={run}>
            {busy ? (phase === "uploading" ? `Uploading ${Math.round(progress * 100)}%` : `Analysing ${kind}...`) : `Analyse ${kind}`}
          </button>
          {file && !busy && <button className="btn-ghost" onClick={() => choose(null)}>Clear</button>}
          {blocked && <span className="text-sm text-warn">Analysis is unavailable until a trained model is installed.</span>}
        </div>
        {busy && (
          <div className="h-1.5 overflow-hidden rounded-full bg-navy" aria-hidden="true">
            <div className={`h-full bg-brand ${phase === "analysing" ? "w-full animate-pulse" : ""}`} style={phase === "uploading" ? { width: `${progress * 100}%` } : undefined} />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-fake">{error}</p>}
      </div>

      {result && (
        <>
          <ReportView analysis={result} previewUrl={previewUrl} />
          <Link to={`/app/reports/${result.id}`} className="btn-ghost">Open saved report</Link>
        </>
      )}
    </div>
  );
}
