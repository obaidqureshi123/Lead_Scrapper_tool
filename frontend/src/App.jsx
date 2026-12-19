import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Loader2 } from "lucide-react";

import { AuthProvider, useAuth } from "./context/AuthContext";
import AccountsPage from "./pages/AccountsPage";
import ApiSettingsPage from "./pages/ApiSettingsPage";
import AuthPage from "./pages/AuthPage";
import LeadScraperPage from "./pages/LeadScraperPage";
import LeadsHistoryPage from "./pages/LeadsHistoryPage";
import UserSkillsCreditsPage from "./pages/UserSkillsCreditsPage";

function AdminOnlyRoute({ children }) {
  const { user } = useAuth();
  if (user?.role !== "admin") {
    return <Navigate to="/" replace />;
  }
  return children;
}

function AppRoutes() {
  const { user, booting } = useAuth();

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8FAF7] text-xs font-medium text-[#475569]">
        <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#65A30D]" />
        <span>Loading session...</span>
      </div>
    );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <Routes>
      <Route path="/" element={<LeadScraperPage />} />
      <Route path="/skills" element={<UserSkillsCreditsPage />} />
      <Route path="/history" element={<LeadsHistoryPage />} />
      <Route
        path="/admin/accounts"
        element={
          <AdminOnlyRoute>
            <AccountsPage />
          </AdminOnlyRoute>
        }
      />
      <Route
        path="/admin/api"
        element={
          <AdminOnlyRoute>
            <ApiSettingsPage />
          </AdminOnlyRoute>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}
