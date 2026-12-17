import { Suspense } from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { LandingPage } from "@/pages/LandingPage";
import { PageLoader } from "@/components/PageLoader";
import { LEGAL_IDS, LEGAL_PATHS } from "@/lib/legal/types";
import {
  Layout,
  LoginPage,
  LegalPage,
  DayView,
  WeekView,
  MonthView,
  VisionBoard,
  HabitTracker,
  ReadingPage,
  SettingsPage,
  AdminPage,
} from "@/lib/lazyPages";

export default function App() {
  return (
    <ThemeProvider>
    <LanguageProvider>
      <PreferencesProvider>
      <AuthProvider>
        <BrowserRouter>
        <Suspense fallback={<PageLoader fullScreen />}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<LoginPage signUp />} />
          <Route path="/verify-email" element={<Navigate to="/login" replace />} />
          {LEGAL_IDS.map((id) => <Route key={id} path={LEGAL_PATHS[id]} element={<LegalPage id={id} />} />)}
          <Route element={<ProtectedRoute />}>
            <Route element={<Layout />}>
              <Route path="/today" element={<DayView />} />
              <Route path="/week" element={<WeekView />} />
              <Route path="/month" element={<MonthView />} />
              <Route path="/vision" element={<VisionBoard />} />
              <Route path="/habits" element={<HabitTracker />} />
              <Route path="/reading" element={<ReadingPage />} />
              {/* Merged pages: keep old links and bookmarks working */}
              <Route path="/year" element={<Navigate to="/vision" replace />} />
              <Route path="/overview" element={<Navigate to="/month" replace />} />
              <Route path="/tracking" element={<Navigate to="/reading" replace />} />
              <Route path="/settings" element={<SettingsPage />} />
              <Route path="/admin" element={<AdminPage />} />
            </Route>
          </Route>
        </Routes>
        </Suspense>
        </BrowserRouter>
      </AuthProvider>
      </PreferencesProvider>
    </LanguageProvider>
    </ThemeProvider>
  );
}
