import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";
import Logo from "./Logo.jsx";

const NAV = [
  { to: "/app", label: "Dashboard", end: true },
  { to: "/app/image", label: "Image detection" },
  { to: "/app/batch", label: "Batch images" },
  { to: "/app/video", label: "Video detection" },
  { to: "/app/live", label: "Live webcam" },
  { to: "/app/history", label: "History" },
  { to: "/app/profile", label: "Profile" },
  { to: "/app/settings", label: "Settings" },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const items = user?.role === "admin" ? [...NAV.slice(0, 6), { to: "/app/admin", label: "Admin" }, ...NAV.slice(6)] : NAV;

  const link = ({ isActive }) =>
    `block rounded-md px-3 py-2 text-sm transition-colors ${isActive ? "bg-brand/15 text-white ring-1 ring-brand/40" : "text-muted hover:bg-raised hover:text-white"}`;

  return (
    <div className="min-h-screen md:flex">
      <header className="flex items-center justify-between border-b border-line bg-navy px-4 py-3 md:hidden">
        <Logo />
        <button className="btn-ghost px-3 py-1.5" aria-expanded={open} aria-controls="sidebar" onClick={() => setOpen(!open)}>{open ? "Close" : "Menu"}</button>
      </header>

      <aside id="sidebar" className={`${open ? "block" : "hidden"} border-r border-line bg-navy md:sticky md:top-0 md:block md:h-screen md:w-60 md:shrink-0`}>
        <div className="hidden px-5 py-5 md:block"><Logo /></div>
        <nav className="space-y-1 px-3 py-3 md:py-0" aria-label="Main">
          {items.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={link} onClick={() => setOpen(false)}>{n.label}</NavLink>)}
        </nav>
        <div className="border-t border-line p-4 md:absolute md:bottom-0 md:w-60">
          <p className="truncate text-sm text-white">{user?.full_name || user?.email}</p>
          <p className="truncate text-xs text-muted">{user?.email}</p>
          <button className="btn-ghost mt-3 w-full" onClick={() => { logout(); nav("/"); }}>Sign out</button>
        </div>
      </aside>

      <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
        <div className="mx-auto max-w-5xl"><Outlet /></div>
      </main>
    </div>
  );
}
