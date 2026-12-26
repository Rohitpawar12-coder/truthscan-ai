import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import api, { errorMessage } from "../api/client.js";
import PageHeader from "../components/PageHeader.jsx";
import ReportView from "../components/ReportView.jsx";

export default function Report() {
  const { id } = useParams();
  const nav = useNavigate();
  const [analysis, setAnalysis] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get(`/api/analysis/${id}`).then((r) => setAnalysis(r.data)).catch((e) => setError(e.response?.status === 404 ? "This analysis does not exist or belongs to another account." : errorMessage(e)));
  }, [id]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(analysis, null, 2)], { type: "application/json" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `truthscan-${id}.json` });
    a.click();
    URL.revokeObjectURL(url);
  };
  const remove = async () => {
    if (!window.confirm("Delete this analysis permanently?")) return;
    await api.delete(`/api/analysis/${id}`);
    nav("/app/history");
  };

  return (
    <>
      <PageHeader title="Analysis report" action={analysis && (
        <div className="flex gap-2"><button className="btn-ghost" onClick={download}>Download JSON</button><button className="btn-danger" onClick={remove}>Delete</button></div>
      )}>
        <Link to="/app/history" className="text-brand-soft hover:underline">Back to history</Link>
      </PageHeader>
      {error && <p role="alert" className="text-fake">{error}</p>}
      {!analysis && !error && <p className="text-muted">Loading...</p>}
      {analysis && <ReportView analysis={analysis} />}
    </>
  );
}
