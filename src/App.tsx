import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LoginPage, RegisterPage } from "@/pages/AuthPages";
import { DashboardPage } from "@/pages/DashboardPage";
import { GuestFeedbackPage, GuestHomePage, GuestLayout, GuestPassportPage, GuestPreferencesPage, GuestStartPage } from "@/pages/GuestPages";
import { PassportDetailPage, PassportsPage } from "@/pages/PassportPages";
import { ProfileDetailPage, ProfilesPage } from "@/pages/ProfilePages";
import { ProtocolDetailPage, ProtocolsPage } from "@/pages/ProtocolPages";
import { ReleaseDetailPage, ReleasePage } from "@/pages/ReleasePages";
import { RoomDetailPage, RoomsPage } from "@/pages/RoomPages";
import { SuitabilityPage } from "@/pages/SuitabilityPage";
import { AuthProvider } from "@/store/auth";

// The charts are large and only supervisors open them, so they load on demand.
const InsightsPage = lazy(() => import("@/pages/InsightsPage").then((m) => ({ default: m.InsightsPage })));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { document.documentElement.scrollTop = 0; }, [pathname]);
  return null;
}

export default function App() {
  return (
    <AuthProvider>
      <TooltipProvider>
        <ScrollToTop />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/guest" element={<GuestLayout />}>
            <Route index element={<GuestStartPage />} />
            <Route path=":bookingRef" element={<GuestHomePage />} />
            <Route path=":bookingRef/preferences" element={<GuestPreferencesPage />} />
            <Route path=":bookingRef/passport" element={<GuestPassportPage />} />
            <Route path=":bookingRef/feedback" element={<GuestFeedbackPage />} />
          </Route>
          <Route element={<AppShell />}>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/profiles" element={<ProfilesPage />} />
            <Route path="/profiles/:bookingRef" element={<ProfileDetailPage />} />
            <Route path="/rooms" element={<RoomsPage />} />
            <Route path="/rooms/:roomNumber" element={<RoomDetailPage />} />
            <Route path="/suitability" element={<SuitabilityPage />} />
            <Route path="/protocols" element={<ProtocolsPage />} />
            <Route path="/protocols/:protocolId" element={<ProtocolDetailPage />} />
            <Route path="/release" element={<ReleasePage />} />
            <Route path="/release/:bookingRef" element={<ReleaseDetailPage />} />
            <Route path="/passports" element={<PassportsPage />} />
            <Route path="/passports/:bookingRef" element={<PassportDetailPage />} />
            <Route path="/insights" element={<Suspense fallback={<p role="status" className="text-sm text-muted-foreground">Loading insights…</p>}><InsightsPage /></Suspense>} />
          </Route>
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
        <Toaster position="top-center" />
      </TooltipProvider>
    </AuthProvider>
  );
}
