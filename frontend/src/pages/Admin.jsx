import { useEffect, useState } from "react";
import api, { errorMessage } from "../api/client.js";
import ModelCard from "../components/ModelCard.jsx";
import PageHeader from "../components/PageHeader.jsx";
import VerdictBadge from "../components/VerdictBadge.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { fmtDate } from "../lib/verdict.js";

export default function Admin() {
  const { user: me } = useAuth();
  const [overview, setOverview] = useState(null);
  const [users, setUsers] = useState([]);
  const [analyses, setAnalyses] = useState([]);
  const [error, setError] = useState("");

  const load = () => Promise.all([api.get("/api/admin/overview"), api.get("/api/admin/users"), api.get("/api/admin/analyses")])
    .then(([o, u, a]) => { setOverview(o.data); setUsers(u.data); setAnalyses(a.data); })
    .catch((e) => setError(errorMessage(e)));
  useEffect(() => { load(); }, []);

  const patch = async (id, body) => {
    setError("");
    try { await api.patch(`/api/admin/users/${id}`, body); await load(); } catch (e) { setError(errorMessage(e)); }
  };

  const cards = overview && [
    ["Users", overview.users], ["Active users", overview.active_users], ["Analyses", overview.analyses],
    ["Average processing", `${(overview.avg_duration_ms / 1000).toFixed(1)} s`],
  ];

  return (
    <>
      <PageHeader title="Admin">Users, usage and model health across the platform.</PageHeader>
      {error && <p role="alert" className="mb-3 text-fake">{error}</p>}
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(cards || []).map(([l, v]) => <div key={l} className="card p-4"><p className="text-sm text-muted">{l}</p><p className="num mt-1 text-3xl text-white">{v}</p></div>)}
        </div>

        <section className="card space-y-3 p-5"><h2 className="font-medium text-white">Model</h2><ModelCard status={overview?.model} /></section>

        <section className="card overflow-x-auto">
          <h2 className="p-4 pb-2 font-medium text-white">Users</h2>
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-line"><tr><th className="th">Email</th><th className="th">Role</th><th className="th">Analyses</th><th className="th">Joined</th><th className="th">Status</th><th className="th" /></tr></thead>
            <tbody className="divide-y divide-line">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="td">{u.email}</td><td className="td capitalize">{u.role}</td><td className="td num">{u.analyses}</td>
                  <td className="td text-muted">{fmtDate(u.created_at)}</td>
                  <td className="td">{u.is_active ? <span className="text-real">Active</span> : <span className="text-fake">Disabled</span>}</td>
                  <td className="td space-x-2 text-right whitespace-nowrap">
                    <button className="btn-ghost px-2.5 py-1" disabled={u.id === me.id} onClick={() => patch(u.id, { role: u.role === "admin" ? "user" : "admin" })}>{u.role === "admin" ? "Make user" : "Make admin"}</button>
                    <button className="btn-ghost px-2.5 py-1" disabled={u.id === me.id} onClick={() => patch(u.id, { is_active: !u.is_active })}>{u.is_active ? "Disable" : "Enable"}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="card overflow-x-auto">
          <h2 className="p-4 pb-2 font-medium text-white">Latest analyses</h2>
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-line"><tr><th className="th">User</th><th className="th">File</th><th className="th">Verdict</th><th className="th">Time</th><th className="th">Date</th></tr></thead>
            <tbody className="divide-y divide-line">
              {analyses.map((a) => (
                <tr key={a.id}><td className="td">{a.user}</td><td className="td max-w-[200px] truncate">{a.filename}</td><td className="td"><VerdictBadge verdict={a.verdict} /></td>
                  <td className="td num">{(a.duration_ms / 1000).toFixed(1)} s</td><td className="td text-muted">{fmtDate(a.created_at)}</td></tr>
              ))}
              {analyses.length === 0 && <tr><td className="td py-8 text-center text-muted" colSpan={5}>No analyses yet.</td></tr>}
            </tbody>
          </table>
        </section>
      </div>
    </>
  );
}
