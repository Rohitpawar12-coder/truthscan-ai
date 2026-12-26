import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api, { errorMessage } from "../api/client.js";
import ModelBanner from "../components/ModelBanner.jsx";
import PageHeader from "../components/PageHeader.jsx";
import VerdictBadge from "../components/VerdictBadge.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useModelStatus } from "../hooks.js";
import { fmtDate, VERDICTS } from "../lib/verdict.js";

export default function Dashboard() {
  const { user } = useAuth();
  const { status, error: statusError } = useModelStatus();
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/api/analysis/stats/overview"), api.get("/api/analysis", { params: { page_size: 5 } })])
      .then(([s, r]) => { setStats(s.data); setRecent(r.data.items); })
      .catch((e) => setError(errorMessage(e)));
  }, []);

  const cards = stats && [
    ["Total analyses", stats.total, "text-white"],
    ["Likely manipulated", stats.by_verdict.fake, "text-fake"],
    ["Likely authentic", stats.by_verdict.real, "text-real"],
    ["Inconclusive or no face", stats.by_verdict.inconclusive + stats.by_verdict.no_face_detected, "text-warn"],
  ];

  return (
    <>
      <PageHeader title={`Welcome${user?.full_name ? `, ${user.full_name.split(" ")[0]}` : ""}`}
        action={<div className="flex gap-2"><Link to="/app/image" className="btn-primary">Analyse image</Link><Link to="/app/video" className="btn-ghost">Analyse video</Link></div>}>
        Your activity over the last two weeks.
      </PageHeader>
      <div className="space-y-5">
        <ModelBanner status={status} error={statusError} />
        {error && <p role="alert" className="text-fake">{error}</p>}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {(cards || Array(4).fill(["", "-", "text-muted"])).map(([l, v, c], i) => (
            <div key={i} className="card p-4"><p className="text-sm text-muted">{l || "Loading"}</p><p className={`num mt-1 text-3xl ${c}`}>{v}</p></div>
          ))}
        </div>

        <section className="card p-4">
          <h2 className="mb-3 text-sm font-medium text-white">Analyses per day</h2>
          {stats?.total === 0 ? <p className="py-10 text-center text-sm text-muted">No analyses yet. Your chart appears after the first one.</p> : (
            <div className="h-64" role="img" aria-label="Stacked bar chart of analyses per day by verdict">
              <ResponsiveContainer>
                <BarChart data={stats?.series || []} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
                  <CartesianGrid stroke="#1b2b4d" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={(d) => d.slice(5)} tick={{ fill: "#8a9bbd", fontSize: 11 }} stroke="#1b2b4d" />
                  <YAxis allowDecimals={false} tick={{ fill: "#8a9bbd", fontSize: 11 }} stroke="#1b2b4d" />
                  <Tooltip cursor={{ fill: "#112046" }} contentStyle={{ background: "#0b1630", border: "1px solid #1b2b4d", borderRadius: 6 }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  {["fake", "real", "inconclusive", "no_face_detected"].map((k) => (
                    <Bar key={k} dataKey={k} name={VERDICTS[k].label} stackId="a" fill={VERDICTS[k].hex} isAnimationActive={false} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card">
          <div className="flex items-center justify-between p-4 pb-2"><h2 className="text-sm font-medium text-white">Recent analyses</h2><Link to="/app/history" className="text-sm text-brand-soft hover:underline">View all</Link></div>
          {recent.length === 0 ? <p className="p-4 pt-2 text-sm text-muted">Nothing analysed yet.</p> : (
            <ul className="divide-y divide-line">
              {recent.map((a) => (
                <li key={a.id}><Link to={`/app/reports/${a.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-raised/40">
                  <span className="min-w-0"><span className="block truncate text-sm text-white">{a.filename}</span><span className="text-xs text-muted">{fmtDate(a.created_at)}</span></span>
                  <VerdictBadge verdict={a.verdict} />
                </Link></li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
