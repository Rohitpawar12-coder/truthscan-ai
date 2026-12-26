import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { errorMessage, isModelNotReady } from "../api/client.js";
import ModelBanner from "../components/ModelBanner.jsx";
import PageHeader from "../components/PageHeader.jsx";
import VerdictBadge from "../components/VerdictBadge.jsx";
import { useModelStatus } from "../hooks.js";
import { fmtSize } from "../lib/verdict.js";

const MAX_FILES = 50;
const MAX_MB = 10;
const CONCURRENCY = 2; // images analysed at the same time
const IMAGE_RE = /\.(jpe?g|png|webp)$/i;
let nextId = 0;

const STATUS_TEXT = { waiting: "Waiting", analysing: "Analysing...", done: "Done", error: "Failed" };

export default function BatchDetection() {
  const { status, error: statusError } = useModelStatus();
  const [items, setItems] = useState([]);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState("");
  const [over, setOver] = useState(false);
  const [modelDown, setModelDown] = useState(false);
  const stopRef = useRef(false);
  const input = useRef(null);
  const urls = useRef([]);

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const update = (id, patch) => setItems((prev) => prev.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  const addFiles = (list) => {
    const skipped = [];
    const accepted = [];
    for (const f of Array.from(list || [])) {
      if (!IMAGE_RE.test(f.name)) { skipped.push(`${f.name}: only JPEG, PNG or WebP`); continue; }
      if (f.size > MAX_MB * 1048576) { skipped.push(`${f.name}: larger than ${MAX_MB} MB`); continue; }
      if (items.length + accepted.length >= MAX_FILES) { skipped.push(`limit of ${MAX_FILES} images reached`); break; }
      const url = URL.createObjectURL(f);
      urls.current.push(url);
      accepted.push({ id: `${Date.now()}-${nextId++}`, file: f, url, status: "waiting", result: null, error: "" });
    }
    setItems((prev) => [...prev, ...accepted]);
    setNotice(skipped.length ? `Skipped: ${skipped.slice(0, 3).join("; ")}${skipped.length > 3 ? ` and ${skipped.length - 3} more` : ""}.` : "");
  };

  const run = async () => {
    const queue = items.filter((i) => i.status === "waiting" || i.status === "error");
    if (!queue.length) return;
    stopRef.current = false;
    setRunning(true);
    let cursor = 0;
    const worker = async () => {
      while (!stopRef.current && cursor < queue.length) {
        const item = queue[cursor++];
        update(item.id, { status: "analysing", error: "" });
        const form = new FormData();
        form.append("file", item.file);
        try {
          const { data } = await api.post("/api/analysis/image", form);
          update(item.id, { status: "done", result: data });
        } catch (err) {
          update(item.id, { status: "error", error: errorMessage(err) });
          if (isModelNotReady(err)) { stopRef.current = true; setModelDown(true); }
        }
      }
    };
    await Promise.all(Array.from({ length: CONCURRENCY }, worker));
    setRunning(false);
  };

  const clearAll = () => {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
    setItems([]);
    setNotice("");
  };
  const remove = (id) => setItems((prev) => prev.filter((i) => i.id !== id));

  const exportCsv = () => {
    // Prefix risky leading characters so spreadsheet apps do not run file names as formulas.
    const cell = (v) => {
      let s = String(v ?? "");
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const rows = [["file", "status", "verdict", "score", "confidence", "faces", "threshold", "report_id", "error"]];
    items.forEach((i) => {
      const r = i.result;
      rows.push([i.file.name, i.status, r?.verdict, r?.fake_probability?.toFixed(4), r?.confidence?.toFixed(4), r?.faces_analyzed, r?.threshold, r?.id, i.error]);
    });
    const csv = "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: "truthscan-batch.csv" });
    a.click();
    URL.revokeObjectURL(url);
  };

  const done = items.filter((i) => i.status === "done");
  const count = (v) => done.filter((i) => i.result.verdict === v).length;
  const pending = items.filter((i) => i.status === "waiting" || i.status === "error").length;
  const blocked = (status && !status.ready) || modelDown;

  return (
    <>
      <PageHeader title="Batch image detection">
        Add up to {MAX_FILES} images and analyse them in one go. Each result is saved to your history.
      </PageHeader>
      <div className="space-y-5">
        <ModelBanner status={status} error={statusError} />

        <div className="card space-y-4 p-5">
          <div
            role="button" tabIndex={0}
            onClick={() => !running && input.current?.click()}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && !running && input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); !running && addFiles(e.dataTransfer.files); }}
            className={`flex min-h-[120px] cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-6 py-6 text-center transition-colors ${over ? "border-brand bg-brand/10" : "border-line bg-navy/60 hover:border-brand/60"} ${running ? "opacity-50" : ""}`}
          >
            <p className="text-sm font-medium text-white">Drop images here or click to select several</p>
            <p className="mt-1 text-xs text-muted">JPEG, PNG or WebP, up to {MAX_MB} MB each. {items.length} of {MAX_FILES} added.</p>
            <input ref={input} type="file" multiple accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="hidden"
              onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
          </div>
          {notice && <p className="text-sm text-warn" role="status">{notice}</p>}

          <div className="flex flex-wrap items-center gap-3">
            {running
              ? <button className="btn-danger" onClick={() => { stopRef.current = true; }}>Stop after current images</button>
              : <button className="btn-primary" disabled={!pending || blocked} onClick={run}>{pending ? `Analyse ${pending} image${pending > 1 ? "s" : ""}` : "Analyse"}</button>}
            <button className="btn-ghost" disabled={!done.length && !items.some((i) => i.status === "error")} onClick={exportCsv}>Download CSV</button>
            <button className="btn-ghost" disabled={running || !items.length} onClick={clearAll}>Clear all</button>
            {blocked && <span className="text-sm text-warn">Analysis is unavailable until a trained model is installed.</span>}
          </div>
        </div>

        {done.length > 0 && (
          <dl className="grid grid-cols-2 gap-3 md:grid-cols-5">
            {[["Analysed", done.length, "text-white"], ["Likely manipulated", count("fake"), "text-fake"], ["Likely authentic", count("real"), "text-real"],
              ["Inconclusive", count("inconclusive"), "text-warn"], ["No face found", count("no_face_detected"), "text-muted"]].map(([l, v, c]) => (
              <div key={l} className="card p-3"><dt className="text-xs text-muted">{l}</dt><dd className={`num text-2xl ${c}`}>{v}</dd></div>
            ))}
          </dl>
        )}

        {items.length > 0 && (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[640px]">
              <thead className="border-b border-line"><tr>
                <th className="th">Image</th><th className="th">Status</th><th className="th">Verdict</th><th className="th">Score</th><th className="th" />
              </tr></thead>
              <tbody className="divide-y divide-line">
                {items.map((i) => (
                  <tr key={i.id}>
                    <td className="td">
                      <div className="flex items-center gap-3">
                        <img src={i.url} alt="" className="h-10 w-10 shrink-0 rounded object-cover" />
                        <div className="min-w-0"><p className="max-w-[220px] truncate text-white">{i.file.name}</p><p className="num text-xs text-muted">{fmtSize(i.file.size)}</p></div>
                      </div>
                    </td>
                    <td className="td">
                      {i.status === "error" ? <span className="text-fake" title={i.error}>{i.error.length > 48 ? `${i.error.slice(0, 48)}...` : i.error}</span>
                        : <span className={i.status === "analysing" ? "animate-pulse text-brand-soft" : "text-muted"}>{STATUS_TEXT[i.status]}</span>}
                    </td>
                    <td className="td">{i.result ? <VerdictBadge verdict={i.result.verdict} /> : <span className="text-muted">-</span>}</td>
                    <td className="td num">{i.result?.fake_probability != null ? i.result.fake_probability.toFixed(3) : "-"}</td>
                    <td className="td whitespace-nowrap text-right">
                      {i.result && <Link to={`/app/reports/${i.result.id}`} className="mr-3 text-sm text-brand-soft hover:underline">Report</Link>}
                      <button className="text-sm text-muted hover:text-fake disabled:opacity-40" disabled={running && i.status === "analysing"} onClick={() => remove(i.id)}>Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {items.length === 0 && <p className="text-sm text-muted">No images added yet. Results will appear here as each image finishes.</p>}
      </div>
    </>
  );
}
