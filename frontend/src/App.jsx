import { Route, Routes } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import { Protected, PublicOnly } from "./components/Guards.jsx";
import Landing from "./pages/Landing.jsx";
import { Login, Register } from "./pages/AuthPages.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import ImageDetection from "./pages/ImageDetection.jsx";
import BatchDetection from "./pages/BatchDetection.jsx";
import VideoDetection from "./pages/VideoDetection.jsx";
import LiveDetection from "./pages/LiveDetection.jsx";
import History from "./pages/History.jsx";
import Report from "./pages/Report.jsx";
import Profile from "./pages/Profile.jsx";
import Admin from "./pages/Admin.jsx";
import Settings from "./pages/Settings.jsx";

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<PublicOnly><Login /></PublicOnly>} />
      <Route path="/register" element={<PublicOnly><Register /></PublicOnly>} />
      <Route path="/app" element={<Protected><Layout /></Protected>}>
        <Route index element={<Dashboard />} />
        <Route path="image" element={<ImageDetection />} />
        <Route path="batch" element={<BatchDetection />} />
        <Route path="video" element={<VideoDetection />} />
        <Route path="live" element={<LiveDetection />} />
        <Route path="history" element={<History />} />
        <Route path="reports/:id" element={<Report />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="admin" element={<Protected admin><Admin /></Protected>} />
      </Route>
      <Route path="*" element={<div className="p-10 text-muted">Page not found.</div>} />
    </Routes>
  );
}
