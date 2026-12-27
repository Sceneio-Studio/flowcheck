import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, RequireAuth } from "@/components/auth";
import { AppLayout } from "@/components/layout";
import LandingPage from "@/pages/landing";
import { LoginPage, RegisterPage, ResetPasswordPage } from "@/pages/auth-pages";
import { DashboardPage } from "@/pages/dashboard";
import { WebsitesPage } from "@/pages/websites";
import { WebsiteDetailPage } from "@/pages/website-detail";
import { JourneysPage, RecorderPage } from "@/pages/journeys";
import { ExecutionsPage, ExecutionDetailPage } from "@/pages/executions";
import { SchedulesPage } from "@/pages/schedules";
import { NotificationsPage } from "@/pages/notifications";
import { ReportsPage } from "@/pages/reports";
import { SettingsPage } from "@/pages/settings";
import { PublicReportPage } from "@/pages/public-report";

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/public/reports/:token" element={<PublicReportPage />} />
        <Route element={<RequireAuth />}>
          <Route path="/app" element={<AppLayout />}>
            <Route index element={<DashboardPage />} />
            <Route path="websites" element={<WebsitesPage />} />
            <Route path="websites/:websiteId" element={<WebsiteDetailPage />} />
            <Route path="journeys" element={<JourneysPage />} />
            <Route path="recorder/:websiteId" element={<RecorderPage />} />
            <Route path="executions" element={<ExecutionsPage />} />
            <Route path="executions/:executionId" element={<ExecutionDetailPage />} />
            <Route path="schedules" element={<SchedulesPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="reports" element={<ReportsPage />} />
            <Route path="settings" element={<SettingsPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AuthProvider>
  );
}
