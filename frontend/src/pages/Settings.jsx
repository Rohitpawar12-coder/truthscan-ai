import ModelCard from "../components/ModelCard.jsx";
import PageHeader from "../components/PageHeader.jsx";
import { useLocalSetting, useModelStatus } from "../hooks.js";

export default function Settings() {
  const { status } = useModelStatus();
  const [interval, setInterval_] = useLocalSetting("ts_live_interval", 1500);
  const [pageSize, setPageSize] = useLocalSetting("ts_page_size", 20);

  return (
    <>
      <PageHeader title="Settings">Preferences are stored in this browser only.</PageHeader>
      <div className="space-y-5">
        <section className="card space-y-4 p-5">
          <h2 className="font-medium text-white">Preferences</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="iv">Webcam analysis interval</label>
              <select id="iv" className="input" value={interval} onChange={(e) => setInterval_(Number(e.target.value))}>
                <option value={1000}>Every 1 second</option><option value={1500}>Every 1.5 seconds</option>
                <option value={3000}>Every 3 seconds</option><option value={5000}>Every 5 seconds</option>
              </select>
              <p className="mt-1 text-xs text-muted">Longer intervals reduce server load. Takes effect next time you start the camera.</p>
            </div>
            <div>
              <label className="label" htmlFor="ps">History rows per page</label>
              <select id="ps" className="input" value={pageSize} onChange={(e) => setPageSize(Number(e.target.value))}>
                {[10, 20, 50].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </div>
          </div>
        </section>

        <section className="card space-y-3 p-5">
          <h2 className="font-medium text-white">Model</h2>
          <ModelCard status={status} />
        </section>

        <section className="card p-5 text-sm text-slate-300">
          <h2 className="mb-2 font-medium text-white">How your data is handled</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>Uploaded images and videos are processed and then discarded. They are not written to permanent storage.</li>
            <li>Each analysis keeps its scores, per-frame results and small face thumbnails in your history. Delete an analysis from History to remove them.</li>
            <li>Webcam frames are scored and immediately discarded. Nothing from live sessions is saved.</li>
          </ul>
        </section>
      </div>
    </>
  );
}
