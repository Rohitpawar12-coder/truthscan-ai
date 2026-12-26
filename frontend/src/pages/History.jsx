import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import PageHeader from "../components/PageHeader.jsx";
import VerdictBadge from "../components/VerdictBadge.jsx";
import { useLocalSetting } from "../hooks.js";
import { fmtDate } from "../lib/verdict.js";

export default function History() {
  const [pageSize] = useLocalSetting("ts_page_size", 20);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ media_type: "", verdict: "", q: "" });
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      const params = { page, page_size: pageSize, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) };
      api.get("/api/analysis", { params }).then((r) => { setData(r.data); setError(""); }).catch((e) => setError(errorMessage(e)));
    }, 250);
    return () => clearTimeout(t);
  }, [page, pageSize, filters]);

  const set = (k) => (e) => { setPage(1); setFilters({ ...filters, [k]: e.target.value }); };
  const remove = async (id) => {
    if (!window.confirm("Delete this analysis permanently?")) return;
    await api.delete(`/api/analysis/${id}`).catch((e) => setError(errorMessage(e)));
    setData((d) => d && { ...d, items: d.items.filter((i) => i.id !== id), total: d.total - 1 });
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  return (
    <>
      <PageHeader title="History">Every image and video you have analysed, newest first.</PageHeader>
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <input className="input" placeholder="Search by file name" value={filters.q} onChange={set("q")} aria-label="Search by file name" />
        <select className="input" value={filters.media_type} onChange={set("media_type")} aria-label="Media type">
          <option value="">All media</option><option value="image">Images</option><option value="video">Videos</option>
        </select>
        <select className="input" value={filters.verdict} onChange={set("verdict")} aria-label="Verdict">
          <option value="">All verdicts</option><option value="real">Likely authentic</option><option value="fake">Likely manipulated</option>
          <option value="inconclusive">Inconclusive</option><option value="no_face_detected">No face found</option>
        </select>
      </div>
      {error && <p role="alert" className="mb-3 text-sm text-fake">{error}</p>}
      <div className="card overflow-x-auto">
        <table className="w-full min-w-[640px]">
          <thead className="border-b border-line"><tr>
            <th className="th">File</th><th className="th">Type</th><th className="th">Verdict</th><th className="th">Score</th><th className="th">Date</th><th className="th" />
          </tr></thead>
          <tbody className="divide-y divide-line">
            {data?.items.map((a) => (
              <tr key={a.id} className="hover:bg-raised/40">
                <td className="td max-w-[220px] truncate"><Link className="text-brand-soft hover:underline" to={`/app/reports/${a.id}`}>{a.filename}</Link></td>
                <td className="td capitalize text-muted">{a.media_type}</td>
                <td className="td"><VerdictBadge verdict={a.verdict} /></td>
                <td className="td num">{a.fake_probability == null ? "-" : a.fake_probability.toFixed(3)}</td>
                <td className="td whitespace-nowrap text-muted">{fmtDate(a.created_at)}</td>
                <td className="td text-right"><button className="text-sm text-muted hover:text-fake" onClick={() => remove(a.id)}>Delete</button></td>
              </tr>
            ))}
            {data && data.items.length === 0 && (
              <tr><td className="td py-10 text-center text-muted" colSpan={6}>
                {data.total === 0 && !filters.q && !filters.verdict && !filters.media_type
                  ? <>Nothing here yet. <Link to="/app/image" className="text-brand-soft underline">Analyse an image</Link> or <Link to="/app/video" className="text-brand-soft underline">a video</Link>.</>
                  : "No analyses match these filters."}
              </td></tr>
            )}
            {!data && <tr><td className="td py-10 text-center text-muted" colSpan={6}>Loading...</td></tr>}
          </tbody>
        </table>
      </div>
      {data && data.total > data.page_size && (
        <div className="mt-4 flex items-center justify-between text-sm text-muted">
          <span>{data.total} analyses</span>
          <div className="flex items-center gap-2">
            <button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
            <span className="num">{page} / {pages}</span>
            <button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>
      )}
    </>
  );
}
