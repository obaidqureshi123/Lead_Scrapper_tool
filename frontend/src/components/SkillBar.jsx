import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Info,
  Loader2,
  Plus,
  Sparkles,
  X,
} from "lucide-react";

export default function SkillBar({
  skills,
  credits,
  selectedSkillId,
  scrapingSkillId,
  quotaAlert,
  statusNotice,
  onScrape,
  onAddSkill,
  onDeleteSkill,
  onDismissAlert,
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSkillName, setNewSkillName] = useState("");
  const [newKeywords, setNewKeywords] = useState("");
  const [addingSkill, setAddingSkill] = useState(false);

  const globalExhausted = credits && credits.total_remaining_today <= 0;
  const activeSkillObj = skills.find((s) => s.id === selectedSkillId);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!newSkillName.trim() || !onAddSkill) return;
    setAddingSkill(true);
    try {
      const ok = await onAddSkill({
        name: newSkillName.trim(),
        custom_query: newKeywords.trim() || null,
      });
      if (ok) {
        setNewSkillName("");
        setNewKeywords("");
        setShowAddForm(false);
      }
    } finally {
      setAddingSkill(false);
    }
  };

  return (
    <section className="rounded-2xl border border-[#E2ECE2] bg-white p-5 shadow-card">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-sm font-bold text-[#0F172A]">
            Select a Skill to Find Buyers
          </h2>
          {activeSkillObj && (
            <span className="rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
              Feed: {activeSkillObj.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {scrapingSkillId && (
            <div className="inline-flex items-center gap-2 rounded-full border border-[#16A34A] bg-[#ECFDF3] px-3 py-1 text-xs font-semibold text-[#166534]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#65A30D]" />
              <span>Dual researchers scanning &amp; verifying...</span>
            </div>
          )}

          {onAddSkill && (
            <button
              type="button"
              onClick={() => setShowAddForm((prev) => !prev)}
              disabled={Boolean(scrapingSkillId)}
              className="inline-flex items-center gap-1 rounded-full border border-[#E2ECE2] bg-[#F8FAF7] px-3 py-1 text-xs font-semibold text-[#166534] transition hover:border-[#16A34A] hover:bg-[#ECFDF3]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{showAddForm ? "Close" : "Add Skill"}</span>
            </button>
          )}
        </div>
      </div>

      {showAddForm && (
        <form
          onSubmit={handleCreate}
          className="mb-4 grid grid-cols-1 gap-2.5 rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] p-3 sm:grid-cols-12"
        >
          <input
            type="text"
            required
            value={newSkillName}
            onChange={(e) => setNewSkillName(e.target.value)}
            placeholder="Skill name (e.g., Shopify Development)"
            className="rounded-xl border border-[#E2ECE2] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder-[#475569]/65 focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A] sm:col-span-5"
          />
          <input
            type="text"
            value={newKeywords}
            onChange={(e) => setNewKeywords(e.target.value)}
            placeholder="Optional custom search keywords..."
            className="rounded-xl border border-[#E2ECE2] bg-white px-3 py-1.5 text-xs text-[#0F172A] placeholder-[#475569]/65 focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A] sm:col-span-5"
          />
          <button
            type="submit"
            disabled={addingSkill || !newSkillName.trim()}
            className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#65A30D] disabled:opacity-40 sm:col-span-2"
          >
            {addingSkill ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            <span>Save</span>
          </button>
        </form>
      )}

      {skills.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E2ECE2] bg-[#F8FAF7] p-4 text-center text-xs text-[#475569]">
          No active skills yet. Click <strong>+ Add Skill</strong> above to create your first skill.
        </div>
      ) : (
        <div className="flex flex-wrap gap-2.5">
          {skills.map((skill) => {
            const isLoading = scrapingSkillId === skill.id;
            const isSelected = selectedSkillId === skill.id;
            const isExhausted = skill.remaining_today <= 0 || globalExhausted;

            return (
              <div key={skill.id} className="group relative inline-flex items-center">
                <button
                  type="button"
                  onClick={() => onScrape(skill)}
                  disabled={Boolean(scrapingSkillId)}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs transition ${
                    onDeleteSkill && skills.length > 1 ? "pr-8" : ""
                  } ${
                    isLoading || isSelected
                      ? "border-[#65A30D] bg-[#16A34A] font-semibold text-[#0F172A] shadow-sm"
                      : isExhausted
                      ? "border-[#F59E0B] bg-[#FFFBEB]/70 font-medium text-[#D97706] hover:bg-[#FFFBEB]"
                      : "border-[#E2ECE2] bg-[#F8FAF7] font-medium text-[#0F172A] hover:border-[#16A34A] hover:bg-[#16A34A] hover:font-semibold hover:text-[#0F172A]"
                  }`}
                >
                  {isLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0F172A]" />
                  ) : (
                    <Sparkles
                      className={`h-3.5 w-3.5 ${
                        isSelected
                          ? "text-[#0F172A]"
                          : isExhausted
                          ? "text-[#D97706]"
                          : "text-[#65A30D]"
                      }`}
                    />
                  )}
                  <span>{skill.name}</span>
                  <span
                    className={`rounded-full px-2 py-0.5 font-mono-num text-[11px] font-bold ${
                      isLoading || isSelected || isExhausted
                        ? "bg-[#FFFBEB] text-[#D97706]"
                        : "bg-[#ECFDF3] text-[#166534]"
                    }`}
                  >
                    {skill.remaining_today}/{skill.allocated_credits}
                  </span>
                </button>

                {onDeleteSkill && skills.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteSkill(skill)}
                    disabled={Boolean(scrapingSkillId)}
                    title={`Remove ${skill.name}`}
                    className="absolute right-2 rounded-full p-0.5 text-[#475569] opacity-60 transition hover:bg-white/80 hover:text-[#D97706] hover:opacity-100"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {quotaAlert && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] px-4 py-2.5 text-xs font-medium text-[#D97706]">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
            <span>{quotaAlert}</span>
          </div>
          <button
            type="button"
            onClick={onDismissAlert}
            className="font-semibold opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {statusNotice && !quotaAlert && (
        <div
          className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            statusNotice.type === "error" || statusNotice.type === "info"
              ? "border-[#F59E0B] bg-[#FFFBEB] text-[#D97706]"
              : "border-[#16A34A] bg-[#ECFDF3] text-[#166534]"
          }`}
        >
          <div className="flex items-center gap-2">
            {statusNotice.type === "error" ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
            ) : statusNotice.type === "info" ? (
              <Info className="h-4 w-4 shrink-0 text-[#D97706]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#65A30D]" />
            )}
            <span>{statusNotice.message}</span>
          </div>
          <button
            type="button"
            onClick={onDismissAlert}
            className="font-semibold opacity-80 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}
    </section>
  );
}
