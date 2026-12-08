import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { PreferencesProvider } from "@/contexts/PreferencesContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { Layout } from "@/components/layout/Layout";
import { LandingPage } from "@/pages/LandingPage";
import { LoginPage } from "@/pages/LoginPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { VerifyEmailPage } from "@/pages/VerifyEmailPage";
import { DayView } from "@/pages/DayView";
import { WeekView } from "@/pages/WeekView";
import { MonthView } from "@/pages/MonthView";
import { VisionBoard } from "@/pages/VisionBoard";
import { HabitTracker } from "@/pages/HabitTracker";
import { ReadingPage } from "@/pages/ReadingPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { AdminPage } from "@/pages/AdminPage";

export default function App() {
  return (
    <ThemeProvider>
    <LanguageProvider>
      <PreferencesProvider>
      <AuthProvider>
        <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />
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
        </BrowserRouter>
      </AuthProvider>
      </PreferencesProvider>
    </LanguageProvider>
    </ThemeProvider>
  );
}
