import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Gauge, Layers, Loader2, Zap } from "lucide-react";

import { api } from "../api/client";
import AppShell from "../components/AppShell";

export default function UserSkillsCreditsPage() {
  const [overview, setOverview] = useState({ credits: null, skills: [] });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.getOverview();
      setOverview(data);
    } catch (err) {
      setErrorMsg(err.message || "Unable to load credit status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const total = overview.credits?.daily_total_credits ?? 80;
  const used = overview.credits?.total_used_today ?? 0;
  const remaining = overview.credits?.total_remaining_today ?? 0;
  const usedPct = total > 0 ? Math.min(100, Math.round((used / total) * 100)) : 0;
  const remainingPct = Math.max(0, 100 - usedPct);

  return (
    <AppShell title="Skills & Credits" credits={overview.credits}>
      {errorMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] px-4 py-2.5 text-xs font-medium text-[#D97706]">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2ECE2] bg-white py-16 text-xs font-medium text-[#475569] shadow-card">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#65A30D]" />
          <span>Loading your credit status...</span>
        </div>
      ) : (
        <>
          {/* Read-only 3-card summary */}
          <section className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-2xl border border-[#E2ECE2] bg-white p-5 shadow-card">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#475569]">
                    Daily Credit Limit
                  </span>
                  <div className="mt-1 font-mono-num text-2xl font-bold text-[#0F172A]">
                    {total}
                  </div>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFFBEB] text-[#D97706]">
                  <Gauge className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-[11px] text-[#475569]">
                Assigned by your administrator
              </p>
            </div>

            <div className="rounded-2xl border border-[#E2ECE2] bg-white p-5 shadow-card">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#475569]">
                    Used vs. Remaining Today
                  </span>
                  <div className="mt-1 font-mono-num text-sm font-bold text-[#0F172A]">
                    {used} used / {remaining} remaining
                  </div>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ECFDF3] text-[#65A30D]">
                  <Zap className="h-4 w-4" />
                </span>
              </div>
              <div className="mt-4 flex h-2 w-full overflow-hidden rounded-full bg-[#F0FDF4]">
                <div
                  className="bg-[#F59E0B] transition-all"
                  style={{ width: `${usedPct}%` }}
                />
                <div
                  className="bg-[#16A34A] transition-all"
                  style={{ width: `${remainingPct}%` }}
                />
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2ECE2] bg-white p-5 shadow-card">
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold text-[#475569]">
                    Active Skills
                  </span>
                  <div className="mt-1 font-mono-num text-2xl font-bold text-[#0F172A]">
                    {overview.skills.length}
                  </div>
                </div>
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#ECFDF3] text-[#65A30D]">
                  <Layers className="h-4 w-4" />
                </span>
              </div>
              <p className="mt-3 text-[11px] text-[#475569]">
                View-only quota breakdown
              </p>
            </div>
          </section>

          {/* Read-only Skill Allocation Table */}
          <section className="overflow-x-auto rounded-2xl border border-[#E2ECE2] bg-white shadow-card">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="bg-[#F0FDF4] text-[11px] font-bold uppercase tracking-wider text-[#166534]">
                  <th className="px-5 py-3.5">Skill Name</th>
                  <th className="px-5 py-3.5">Allocated Credits</th>
                  <th className="px-5 py-3.5">Used Today</th>
                  <th className="px-5 py-3.5">Remaining Today</th>
                  <th className="px-5 py-3.5">Usage Progress</th>
                </tr>
              </thead>
              <tbody>
                {overview.skills.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-10 text-center text-xs text-[#475569]">
                      No active skills configured. Add a skill in Lead Scraper to get started.
                    </td>
                  </tr>
                ) : (
                  overview.skills.map((skill) => {
                    const pct =
                      skill.allocated_credits > 0
                        ? Math.min(
                            100,
                            Math.round((skill.used_today / skill.allocated_credits) * 100)
                          )
                        : 0;
                    return (
                      <tr
                        key={skill.id}
                        className="border-t border-[#E2ECE2] text-xs transition hover:bg-[#F0FDF4]/50"
                      >
                        <td className="px-5 py-3.5 font-semibold text-[#0F172A]">
                          {skill.name}
                        </td>
                        <td className="px-5 py-3.5 font-mono-num font-bold text-[#0F172A]">
                          {skill.allocated_credits}
                        </td>
                        <td className="px-5 py-3.5 font-mono-num text-[#475569]">
                          {skill.used_today}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="rounded-full bg-[#ECFDF3] px-2.5 py-0.5 font-mono-num text-[11px] font-bold text-[#166534]">
                            {skill.remaining_today}
                          </span>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="w-36">
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F0FDF4]">
                              <div
                                className={`h-full rounded-full ${
                                  pct >= 90 ? "bg-[#F59E0B]" : "bg-[#16A34A]"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </section>
        </>
      )}
    </AppShell>
  );
}
