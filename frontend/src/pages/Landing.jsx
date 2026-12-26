import { Link } from "react-router-dom";
import Logo from "../components/Logo.jsx";
import ScoreScale from "../components/ScoreScale.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useModelStatus } from "../hooks.js";

const STEPS = [
  ["Upload", "Add an image or a video. Files are deleted as soon as analysis finishes."],
  ["Find faces", "Faces are located and cropped with some surrounding context."],
  ["Score", "A convolutional neural network (EfficientNet-B0) rates each face crop."],
  ["Review", "You get a verdict, a score against the threshold, and the frames that drove it."],
];

export default function Landing() {
  const { user } = useAuth();
  const { status } = useModelStatus();

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? <Link to="/app" className="btn-primary">Open dashboard</Link> : (
            <><Link to="/login" className="btn-ghost">Sign in</Link><Link to="/register" className="btn-primary">Create account</Link></>
          )}
        </nav>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-10 md:grid-cols-[1.15fr_1fr] md:pt-16">
          <div>
            <h1 className="max-w-xl text-4xl font-semibold leading-tight tracking-tight text-white md:text-5xl">
              Check whether a face in an image or video has been manipulated.
            </h1>
            <p className="mt-5 max-w-lg text-base text-muted">
              TRUTHSCAN AI scores faces with a trained neural network and shows you how close each result is to the decision line, so you can judge how much weight it deserves.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to={user ? "/app/image" : "/register"} className="btn-primary px-5 py-2.5">Analyse a file</Link>
              <a href="#limits" className="btn-ghost px-5 py-2.5">What it cannot do</a>
            </div>
            <p className="mt-6 text-sm text-muted">
              Model status:{" "}
              {status == null ? "checking" : status.ready
                ? <span className="text-real">ready (version {status.version || "unversioned"})</span>
                : <span className="text-warn">no trained model installed, analysis is disabled</span>}
            </p>
          </div>

          <div className="card p-5">
            <p className="text-sm font-medium text-white">How a result reads</p>
            <p className="mb-4 mt-1 text-sm text-muted">The marker is the model's score. The shaded band is where it is too close to call.</p>
            <ScoreScale score={0.82} threshold={0.5} sample />
          </div>
        </section>

        <section className="border-y border-line bg-navy/60">
          <div className="mx-auto max-w-6xl px-5 py-14">
            <h2 className="text-xl font-semibold text-white">From file to report</h2>
            <ol className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {STEPS.map(([t, d], i) => (
                <li key={t} className="border-l-2 border-brand/50 pl-4">
                  <p className="text-xs text-muted">Step {i + 1}</p>
                  <p className="mt-0.5 font-medium text-white">{t}</p>
                  <p className="mt-1 text-sm text-muted">{d}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="limits" className="mx-auto max-w-6xl px-5 py-14">
          <h2 className="text-xl font-semibold text-white">What it cannot do</h2>
          <div className="mt-5 grid gap-6 text-sm text-slate-300 md:grid-cols-3">
            <p><span className="font-medium text-white">It is not proof.</span> Scores are estimates. A high score is a reason to investigate, and a low score does not certify a file as genuine.</p>
            <p><span className="font-medium text-white">It only knows what it was trained on.</span> Methods, cameras and compression levels outside the training data can lower accuracy sharply.</p>
            <p><span className="font-medium text-white">It looks at faces.</span> Frontal faces are required. Edited audio, scenes or objects with no face are not assessed.</p>
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-6 text-center text-xs text-muted">TRUTHSCAN AI. Results are decision support, not forensic evidence.</footer>
    </div>
  );
}
