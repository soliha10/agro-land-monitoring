import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { DemoRunner } from "@/demo/DemoRunner";
import { useLocale } from "@/i18n";
import { Shell } from "@/layout/Shell";
import { ChangeControl } from "@/pages/ChangeControl";
import { Farms } from "@/pages/Farms";
import { Irrigation } from "@/pages/Irrigation";
import { Login } from "@/pages/Login";
import { MapPage } from "@/pages/MapPage";
import { Missions } from "@/pages/Missions";
import { Overview } from "@/pages/Overview";
import { Portal, PortalPublic } from "@/pages/Portal";
import { Reports } from "@/pages/Reports";
import { Signals } from "@/pages/Signals";
import { Viewer3D } from "@/pages/Viewer3D";
import { satellite } from "@/render/imagery";
import { MissionRunner } from "@/sim/MissionRunner";
import { useApp } from "@/store/app";

export function App() {
  const user = useApp((s) => s.user);
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  useEffect(() => {
    // Warm the satellite epochs once; every map and thumbnail reuses them.
    satellite(2026).then(() => satellite(2025));
  }, []);

  return (
    <BrowserRouter>
      <MissionRunner />
      <Toaster theme="dark" position="top-right" richColors />
      {user ? (
        <>
          <DemoRunner />
          <Routes>
            <Route element={<Shell />}>
              <Route index element={<Overview />} />
              <Route path="map" element={<MapPage />} />
              <Route path="changes" element={<ChangeControl />} />
              <Route path="signals" element={<Signals />} />
              <Route path="missions" element={<Missions />} />
              <Route path="viewer" element={<Viewer3D />} />
              <Route path="irrigation" element={<Irrigation />} />
              <Route path="farms" element={<Farms />} />
              <Route path="portal" element={<Portal />} />
              <Route path="reports" element={<Reports />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </>
      ) : (
        <Routes>
          <Route path="portal" element={<PortalPublic />} />
          <Route path="*" element={<Login />} />
        </Routes>
      )}
    </BrowserRouter>
  );
}
