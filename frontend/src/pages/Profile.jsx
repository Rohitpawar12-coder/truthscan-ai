import { useState } from "react";
import api, { errorMessage } from "../api/client.js";
import PageHeader from "../components/PageHeader.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { fmtDate } from "../lib/verdict.js";

export default function Profile() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.full_name || "");
  const [pw, setPw] = useState({ current_password: "", new_password: "" });
  const [msg, setMsg] = useState({ profile: "", password: "" });
  const [err, setErr] = useState({ profile: "", password: "" });

  const saveProfile = async (e) => {
    e.preventDefault(); setErr((x) => ({ ...x, profile: "" }));
    try { const { data } = await api.patch("/api/users/me", { full_name: name }); setUser(data); setMsg((m) => ({ ...m, profile: "Profile saved." })); }
    catch (ex) { setErr((x) => ({ ...x, profile: errorMessage(ex) })); }
  };
  const savePassword = async (e) => {
    e.preventDefault(); setErr((x) => ({ ...x, password: "" })); setMsg((m) => ({ ...m, password: "" }));
    try { await api.post("/api/users/me/password", pw); setPw({ current_password: "", new_password: "" }); setMsg((m) => ({ ...m, password: "Password changed." })); }
    catch (ex) { setErr((x) => ({ ...x, password: errorMessage(ex) })); }
  };

  return (
    <>
      <PageHeader title="Profile">Manage your account details.</PageHeader>
      <div className="grid gap-5 md:grid-cols-2">
        <form onSubmit={saveProfile} className="card space-y-4 p-5">
          <h2 className="font-medium text-white">Account</h2>
          <div><label className="label" htmlFor="pemail">Email</label><input id="pemail" className="input opacity-70" value={user.email} disabled /></div>
          <div><label className="label" htmlFor="pname">Full name</label><input id="pname" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} /></div>
          <p className="text-xs text-muted">Role: {user.role}. Member since {fmtDate(user.created_at)}.</p>
          {err.profile && <p role="alert" className="text-sm text-fake">{err.profile}</p>}
          {msg.profile && <p role="status" className="text-sm text-real">{msg.profile}</p>}
          <button className="btn-primary">Save changes</button>
        </form>
        <form onSubmit={savePassword} className="card space-y-4 p-5">
          <h2 className="font-medium text-white">Change password</h2>
          <div><label className="label" htmlFor="cur">Current password</label><input id="cur" className="input" type="password" autoComplete="current-password" required value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></div>
          <div><label className="label" htmlFor="new">New password</label><input id="new" className="input" type="password" autoComplete="new-password" minLength={8} maxLength={72} required value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></div>
          {err.password && <p role="alert" className="text-sm text-fake">{err.password}</p>}
          {msg.password && <p role="status" className="text-sm text-real">{msg.password}</p>}
          <button className="btn-primary">Update password</button>
        </form>
      </div>
    </>
  );
}
