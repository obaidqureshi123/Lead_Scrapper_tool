import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Loader2,
  Power,
  Search,
  Users,
} from "lucide-react";

import { api } from "../api/client";
import AppShell from "../components/AppShell";

function AccountRow({ account, onSaveCredits, onToggleStatus, savingId }) {
  const [creditInput, setCreditInput] = useState(String(account.daily_credit_limit));

  useEffect(() => {
    setCreditInput(String(account.daily_credit_limit));
  }, [account.daily_credit_limit]);

  const isDisabled = account.status !== "active";
  const isBusy = savingId === account.id;

  const handleSave = async (e) => {
    e.preventDefault();
    const parsed = Number.parseInt(creditInput, 10);
    if (!Number.isFinite(parsed) || parsed < 1) return;
    await onSaveCredits(account.id, parsed);
  };

  return (
    <tr className="border-t border-[#E2ECE2] text-xs transition hover:bg-[#F0FDF4]/50">
      <td className="px-4 py-3.5">
        <div className="font-semibold text-[#0F172A]">{account.full_name}</div>
        <div className="font-mono-num text-[11px] text-[#475569]">
          @{account.username}
        </div>
      </td>

      <td className="px-4 py-3.5 text-[#0F172A]">{account.company_name}</td>

      <td className="px-4 py-3.5 text-[#475569]">{account.email}</td>

      <td className="px-4 py-3.5">
        <span
          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
            isDisabled
              ? "bg-[#FFFBEB] text-[#D97706]"
              : "bg-[#ECFDF3] text-[#166534]"
          }`}
        >
          {isDisabled ? "Disabled" : "Active"}
        </span>
      </td>

      <td className="px-4 py-3.5 font-mono-num font-semibold text-[#0F172A]">
        {account.used_today} / {account.daily_credit_limit}
      </td>

      <td className="px-4 py-3.5">
        <form onSubmit={handleSave} className="flex items-center gap-1.5">
          <input
            type="number"
            min={1}
            max={10000}
            value={creditInput}
            onChange={(e) => setCreditInput(e.target.value)}
            aria-label={`Daily credit limit for ${account.username}`}
            className="w-20 rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] px-2.5 py-1.5 font-mono-num text-xs font-bold text-[#0F172A] focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
          />
          <button
            type="submit"
            disabled={isBusy}
            className="rounded-full bg-[#F59E0B] px-3 py-1.5 text-[11px] font-semibold text-[#D97706] transition hover:bg-[#EAB308] disabled:opacity-40"
          >
            Save Credits
          </button>
        </form>
      </td>

      <td className="px-4 py-3.5 text-right">
        <button
          type="button"
          onClick={() =>
            onToggleStatus(account.id, isDisabled ? "active" : "disabled")
          }
          disabled={isBusy}
          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold transition disabled:opacity-40 ${
            isDisabled
              ? "bg-[#16A34A] text-[#0F172A] hover:bg-[#65A30D]"
              : "border border-[#F59E0B] bg-[#FFFBEB] text-[#D97706] hover:bg-[#F59E0B]"
          }`}
        >
          {isDisabled ? (
            <>
              <Power className="h-3 w-3" />
              <span>Enable Account</span>
            </>
          ) : (
            <>
              <Ban className="h-3 w-3" />
              <span>Disable Account</span>
            </>
          )}
        </button>
      </td>
    </tr>
  );
}

export default function AccountsPage() {
  const [credits, setCredits] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [banner, setBanner] = useState(null);

  const loadCredits = useCallback(async () => {
    try {
      const overview = await api.getOverview();
      setCredits(overview.credits);
    } catch {
      // ignore non-critical header error
    }
  }, []);

  const loadAccounts = useCallback(async () => {
    try {
      const data = await api.getAdminUsers(searchQuery);
      setAccounts(data);
    } catch (err) {
      setBanner({
        type: "error",
        message: err.message || "Failed to load user accounts.",
      });
    } finally {
      setLoading(false);
    }
  }, [searchQuery]);

  useEffect(() => {
    loadCredits();
  }, [loadCredits]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAccounts();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadAccounts]);

  const handleSaveCredits = async (userId, limit) => {
    setSavingId(userId);
    setBanner(null);
    try {
      const updated = await api.updateUserCredits(userId, limit);
      setAccounts((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      setBanner({
        type: "success",
        message: `Updated @${updated.username}'s daily credit limit to ${updated.daily_credit_limit}.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        message: err.message || "Unable to update user credits.",
      });
    } finally {
      setSavingId(null);
    }
  };

  const handleToggleStatus = async (userId, nextStatus) => {
    setSavingId(userId);
    setBanner(null);
    try {
      const updated = await api.updateUserStatus(userId, nextStatus);
      setAccounts((prev) => prev.map((u) => (u.id === userId ? updated : u)));
      setBanner({
        type: "success",
        message:
          nextStatus === "disabled"
            ? `Disabled @${updated.username}. Access and logins are now blocked.`
            : `Re-enabled @${updated.username}.`,
      });
    } catch (err) {
      setBanner({
        type: "error",
        message: err.message || "Unable to update account status.",
      });
    } finally {
      setSavingId(null);
    }
  };

  return (
    <AppShell title="Accounts" credits={credits}>
      {banner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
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

      {/* Search & Count Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2ECE2] bg-white px-5 py-3.5 shadow-card">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#475569]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, username, company, email..."
            className="w-full rounded-full border border-[#E2ECE2] bg-[#F8FAF7] py-2 pl-9 pr-3 text-xs text-[#0F172A] placeholder-[#475569]/65 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
          />
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0FDF4] px-3 py-1 font-mono-num text-xs font-semibold text-[#166534]">
          <Users className="h-3.5 w-3.5 text-[#65A30D]" />
          <span>{accounts.length} registered</span>
        </span>
      </div>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2ECE2] bg-white py-16 text-xs font-medium text-[#475569] shadow-card">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#65A30D]" />
          <span>Loading user accounts...</span>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E2ECE2] bg-white shadow-card">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="bg-[#F0FDF4] text-[11px] font-bold uppercase tracking-wider text-[#166534]">
                <th className="px-4 py-3.5">User &amp; Username</th>
                <th className="px-4 py-3.5">Company</th>
                <th className="px-4 py-3.5">Email</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Used / Limit</th>
                <th className="px-4 py-3.5">Credit Limit</th>
                <th className="px-4 py-3.5 text-right">Account Access</th>
              </tr>
            </thead>
            <tbody>
              {accounts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-12 text-center text-xs text-[#475569]">
                    No registered users found.
                  </td>
                </tr>
              ) : (
                accounts.map((account) => (
                  <AccountRow
                    key={account.id}
                    account={account}
                    onSaveCredits={handleSaveCredits}
                    onToggleStatus={handleToggleStatus}
                    savingId={savingId}
                  />
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </AppShell>
  );
}
