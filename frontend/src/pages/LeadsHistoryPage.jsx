import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2 } from "lucide-react";

import { api } from "../api/client";
import AppShell from "../components/AppShell";
import VerifiedLeadsTable from "../components/VerifiedLeadsTable";
import { useAuth } from "../context/AuthContext";

export default function LeadsHistoryPage() {
  const { user } = useAuth();
  const [credits, setCredits] = useState(null);
  const [leads, setLeads] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("mine");
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);

  const loadCredits = useCallback(async () => {
    try {
      const overview = await api.getOverview();
      setCredits(overview.credits);
    } catch {
      // ignore non-critical header error
    }
  }, []);

  const loadLeads = useCallback(async () => {
    try {
      const data = await api.getLeadsHistory(
        searchQuery,
        user?.role === "admin" ? ownerFilter : "mine"
      );
      setLeads(data);
    } catch (err) {
      setBanner({
        type: "error",
        message: err.message || "Failed to load leads history.",
      });
    } finally {
      setLoading(false);
    }
  }, [searchQuery, ownerFilter, user?.role]);

  useEffect(() => {
    loadCredits();
  }, [loadCredits]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLeads();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadLeads]);

  const handleDeleteLead = async (leadId) => {
    setBanner(null);
    try {
      await api.deleteLead(leadId);
      setLeads((prev) => prev.filter((item) => item.id !== leadId));
      setBanner({ type: "success", message: "Lead removed from history." });
    } catch (err) {
      setBanner({
        type: "error",
        message: err.message || "Failed to remove lead.",
      });
    }
  };

  return (
    <AppShell title="Leads History" credits={credits}>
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

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2ECE2] bg-white py-16 text-xs font-medium text-[#475569] shadow-card">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#65A30D]" />
          <span>Loading verified leads history...</span>
        </div>
      ) : (
        <VerifiedLeadsTable
          leads={leads}
          isAdmin={user?.role === "admin"}
          ownerFilter={ownerFilter}
          onOwnerFilterChange={setOwnerFilter}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          onDeleteLead={handleDeleteLead}
        />
      )}
    </AppShell>
  );
}
