import { useCallback, useEffect, useRef, useState } from "react";
import api, { errorMessage, isModelNotReady } from "../api/client.js";
import ModelBanner from "../components/ModelBanner.jsx";
import PageHeader from "../components/PageHeader.jsx";
import ScoreScale from "../components/ScoreScale.jsx";
import VerdictBadge from "../components/VerdictBadge.jsx";
import { useLocalSetting, useModelStatus } from "../hooks.js";
import { boxColor } from "../lib/verdict.js";

const WINDOW = 8; // frames averaged to stabilise the displayed score

export default function LiveDetection() {
  const { status, error: statusError } = useModelStatus();
  const [interval] = useLocalSetting("ts_live_interval", 1500);
  const video = useRef(null), canvas = useRef(null), stream = useRef(null), timer = useRef(null), busy = useRef(false);
  const scores = useRef([]);
  const [running, setRunning] = useState(false);
  const [frame, setFrame] = useState(null);
  const [smooth, setSmooth] = useState(null);
  const [error, setError] = useState("");

  const stop = useCallback(() => {
    clearInterval(timer.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setRunning(false);
  }, []);
  useEffect(() => stop, [stop]);

  const tick = useCallback(async () => {
    const v = video.current, c = canvas.current;
    if (!v || busy.current || v.readyState < 2) return;
    busy.current = true;
    try {
      const w = Math.min(640, v.videoWidth);
      c.width = w; c.height = Math.round((v.videoHeight / v.videoWidth) * w);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.8));
      const form = new FormData();
      form.append("file", blob, "frame.jpg");
      const { data } = await api.post("/api/analysis/live-frame", form);
      setFrame(data);
      if (data.fake_probability != null) {
        scores.current = [...scores.current, data.fake_probability].slice(-WINDOW);
        setSmooth(scores.current.reduce((a, b) => a + b, 0) / scores.current.length);
      }
      setError("");
    } catch (err) {
      setError(errorMessage(err));
      if (isModelNotReady(err)) stop();
    } finally {
      busy.current = false;
    }
  }, [stop]);

  const start = async () => {
    setError(""); scores.current = []; setSmooth(null); setFrame(null);
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: "user" }, audio: false });
      video.current.srcObject = stream.current;
      await video.current.play();
      setRunning(true);
      timer.current = setInterval(tick, interval);
    } catch {
      setError("Camera access was blocked or no camera was found. Allow camera access in your browser and try again.");
    }
  };

  const thr = frame?.threshold ?? status?.threshold ?? 0.5;
  const verdictNow = smooth == null ? null : smooth >= thr + 0.1 ? "fake" : smooth <= thr - 0.1 ? "real" : "inconclusive";
  const blocked = status && !status.ready;

  return (
    <>
      <PageHeader title="Live webcam detection">
        Frames from your camera are sent to the server for scoring about every {(interval / 1000).toFixed(1)} seconds. Nothing from this session is saved.
      </PageHeader>
      <div className="space-y-5">
        <ModelBanner status={status} error={statusError} />
        <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
          <div className="card overflow-hidden p-0">
            <div className="relative bg-black">
              <video ref={video} muted playsInline className="block aspect-video w-full object-contain" />
              {running && frame?.faces?.map((f, i) => (
                <div key={i} className="absolute border-2" style={{
                  left: `${(f.box[0] / frame.width) * 100}%`, top: `${(f.box[1] / frame.height) * 100}%`,
                  width: `${(f.box[2] / frame.width) * 100}%`, height: `${(f.box[3] / frame.height) * 100}%`,
                  borderColor: boxColor(f.fake_probability, thr),
                }} />
              ))}
              {!running && <div className="absolute inset-0 grid place-items-center text-sm text-muted">Camera is off</div>}
            </div>
            <canvas ref={canvas} className="hidden" />
            <div className="flex items-center gap-3 border-t border-line p-4">
              {running ? <button className="btn-danger" onClick={stop}>Stop</button>
                : <button className="btn-primary" onClick={start} disabled={blocked}>Start camera</button>}
              {running && <span className="text-sm text-muted">Analysing</span>}
            </div>
          </div>

          <div className="card space-y-4 p-4">
            <h2 className="text-sm font-medium text-white">Current reading</h2>
            {smooth == null ? (
              <p className="text-sm text-muted">{running ? (frame && frame.faces.length === 0 ? "No face in view. Face the camera in good light." : "Waiting for the first result...") : "Start the camera to see a reading."}</p>
            ) : (
              <>
                <VerdictBadge verdict={verdictNow} />
                <p className="num text-3xl text-white">{smooth.toFixed(3)}</p>
                <ScoreScale score={smooth} threshold={thr} band={frame?.inconclusive_band ?? 0.1} compact />
                <p className="text-xs text-muted">Average of the last {Math.min(WINDOW, scores.current.length)} readings. A single frame can be noisy; wait for several.</p>
              </>
            )}
            {error && <p role="alert" className="text-sm text-fake">{error}</p>}
          </div>
        </div>
      </div>
    </>
  );
}
