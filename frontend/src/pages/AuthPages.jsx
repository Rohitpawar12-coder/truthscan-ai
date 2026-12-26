import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { errorMessage } from "../api/client.js";
import Logo from "../components/Logo.jsx";
import { useAuth } from "../context/AuthContext.jsx";

function Shell({ title, sub, children, footer }) {
  return (
    <div className="grid min-h-screen place-items-center px-4">
      <div className="w-full max-w-sm">
        <Link to="/" className="mb-8 block"><Logo /></Link>
        <h1 className="text-2xl font-semibold text-white">{title}</h1>
        <p className="mb-6 mt-1 text-sm text-muted">{sub}</p>
        <div className="card p-5">{children}</div>
        <p className="mt-5 text-center text-sm text-muted">{footer}</p>
      </div>
    </div>
  );
}

function useSubmit(fn) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setError(""); setBusy(true);
    try { await fn(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return { error, busy, submit };
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: "", password: "" });
  const { error, busy, submit } = useSubmit(async () => { await login(f.email, f.password); nav(loc.state?.from || "/app", { replace: true }); });
  return (
    <Shell title="Sign in" sub="Welcome back." footer={<>No account? <Link className="text-brand-soft underline" to="/register">Create one</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="email">Email</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div><label className="label" htmlFor="password">Password</label>
          <input id="password" className="input" type="password" autoComplete="current-password" required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
        {error && <p role="alert" className="text-sm text-fake">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Signing in..." : "Sign in"}</button>
      </form>
    </Shell>
  );
}

export function Register() {
  const { register } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ full_name: "", email: "", password: "" });
  const { error, busy, submit } = useSubmit(async () => { await register(f.email, f.password, f.full_name); nav("/app", { replace: true }); });
  return (
    <Shell title="Create your account" sub="Free to use while you evaluate the platform." footer={<>Already registered? <Link className="text-brand-soft underline" to="/login">Sign in</Link></>}>
      <form onSubmit={submit} className="space-y-4">
        <div><label className="label" htmlFor="name">Full name</label>
          <input id="name" className="input" autoComplete="name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} /></div>
        <div><label className="label" htmlFor="email">Email</label>
          <input id="email" className="input" type="email" autoComplete="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
        <div><label className="label" htmlFor="password">Password</label>
          <input id="password" className="input" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
          <p className="mt-1 text-xs text-muted">At least 8 characters.</p></div>
        {error && <p role="alert" className="text-sm text-fake">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Creating account..." : "Create account"}</button>
      </form>
    </Shell>
  );
}
