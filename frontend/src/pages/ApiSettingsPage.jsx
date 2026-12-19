import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Gauge, Loader2, Save } from "lucide-react";

import { api } from "../api/client";
import ApiConfigCard from "../components/ApiConfigCard";
import AppShell from "../components/AppShell";

export default function ApiSettingsPage() {
  const [dashboard, setDashboard] = useState(null);
  const [adminGoal, setAdminGoal] = useState("83");
  const [defaultUserGoal, setDefaultUserGoal] = useState("80");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState(null);

  const loadDashboard = useCallback(async () => {
    try {
      const data = await api.getAdminDashboard();
      setDashboard(data);
      setAdminGoal(String(data.settings.daily_total_credits));
      setDefaultUserGoal(String(data.settings.default_user_credits));
    } catch (err) {
      setBanner({
        type: "error",
        message: err.message || "Failed to load API settings.",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleSave = async (payload, successMsg = "Settings saved.") => {
    setSaving(true);
    setBanner(null);
    try {
      const updated = await api.updateAdminSettings(payload);
      setDashboard(updated);
      setAdminGoal(String(updated.settings.daily_total_credits));
      setDefaultUserGoal(String(updated.settings.default_user_credits));
      setBanner({ type: "success", message: successMsg });
      return true;
    } catch (err) {
      setBanner({
        type: "error",
        message: err.message || "Failed to save settings.",
      });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveDefaults = async (e) => {
    e.preventDefault();
    const adminVal = Number.parseInt(adminGoal, 10);
    const userVal = Number.parseInt(defaultUserGoal, 10);
    if (!Number.isFinite(adminVal) || adminVal < 1) return;
    if (!Number.isFinite(userVal) || userVal < 1) return;
    await handleSave(
      {
        daily_total_credits: adminVal,
        default_user_credits: userVal,
      },
      "Credit defaults updated."
    );
  };

  return (
    <AppShell title="API Settings" credits={dashboard?.credits}>
      {banner && (
        <div
          className={`mx-auto flex max-w-3xl items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            banner.type === "error"
              ? "border-[#F59E0B] bg-[#FFFBEB] text-[#D97706]"
              : "border-[#16A34A] bg-[#ECFDF3] text-[#166534]"
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === "error" ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#65A30D]" />
            )}
            <span>{banner.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="font-semibold opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {loading || !dashboard ? (
        <div className="mx-auto flex max-w-3xl items-center justify-center rounded-2xl border border-[#E2ECE2] bg-white py-16 text-xs font-medium text-[#475569] shadow-card">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#65A30D]" />
          <span>Loading API &amp; credit configuration...</span>
        </div>
      ) : (
        <div className="space-y-6">
          <ApiConfigCard
            settings={dashboard.settings}
            onSave={(payload) => handleSave(payload, "API key configuration saved.")}
            saving={saving}
          />

          {/* Credit Defaults Card */}
          <form
            onSubmit={handleSaveDefaults}
            className="mx-auto max-w-3xl rounded-2xl border border-[#E2ECE2] bg-white p-5 shadow-card"
          >
            <div className="mb-4 flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FFFBEB] text-[#D97706]">
                <Gauge className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Daily Credit Defaults
                </h2>
                <p className="text-xs text-[#475569]">
                  Configure Admin&apos;s daily credit cap and the default credit limit for newly registered users.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                  Default Credits for New Users
                </label>
                <input
                  type="number"
                  min={1}
                  value={defaultUserGoal}
                  onChange={(e) => setDefaultUserGoal(e.target.value)}
                  className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] px-3 py-2 font-mono-num text-xs font-bold text-[#0F172A] focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                  Admin Daily Credit Goal
                </label>
                <input
                  type="number"
                  min={1}
                  value={adminGoal}
                  onChange={(e) => setAdminGoal(e.target.value)}
                  className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] px-3 py-2 font-mono-num text-xs font-bold text-[#0F172A] focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                />
              </div>
            </div>

            <div className="mt-4 flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#F59E0B] px-4 py-2 text-xs font-semibold text-[#D97706] shadow-sm transition hover:bg-[#EAB308] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                <span>Save Credit Defaults</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
