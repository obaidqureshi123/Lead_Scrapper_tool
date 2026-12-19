import { useState } from "react";
import { Eye, EyeOff, KeyRound, Save, Trash2 } from "lucide-react";

function SourceBadge({ status }) {
  if (!status?.configured) {
    return (
      <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#D97706]">
        Missing
      </span>
    );
  }
  if (status.source === "database") {
    return (
      <span className="rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
        SQLite Override
      </span>
    );
  }
  return (
    <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#D97706]">
      .env Fallback
    </span>
  );
}

export default function ApiConfigCard({ settings, onSave, saving }) {
  const [serperInput, setSerperInput] = useState("");
  const [geminiInput, setGeminiInput] = useState("");
  const [showSerper, setShowSerper] = useState(false);
  const [showGemini, setShowGemini] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = {};
    if (serperInput.trim()) payload.serper_api_key = serperInput.trim();
    if (geminiInput.trim()) payload.gemini_api_key = geminiInput.trim();
    if (Object.keys(payload).length === 0) return;

    const ok = await onSave(payload);
    if (ok) {
      setSerperInput("");
      setGeminiInput("");
    }
  };

  const handleClearDbKey = async (field) => {
    await onSave({ [field]: "" });
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-3xl space-y-6">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {/* SERPER_API_KEY Card */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#E2ECE2] bg-white p-5 shadow-card">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ECFDF3] text-[#65A30D]">
                  <KeyRound className="h-4 w-4" />
                </span>
                <span className="text-xs font-bold text-[#0F172A]">
                  SERPER_API_KEY
                </span>
              </div>
              <SourceBadge status={settings?.serper_api_key} />
            </div>

            {settings?.serper_api_key?.masked_value && (
              <div className="mb-3 font-mono-num text-[11px] text-[#475569]">
                Current: {settings.serper_api_key.masked_value}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showSerper ? "text" : "password"}
                value={serperInput}
                onChange={(e) => setSerperInput(e.target.value)}
                placeholder="Enter new Serper key..."
                className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] py-2 pl-3 pr-9 text-xs text-[#0F172A] placeholder-[#475569]/65 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
              />
              <button
                type="button"
                onClick={() => setShowSerper((prev) => !prev)}
                aria-label="Toggle Serper key visibility"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A]"
              >
                {showSerper ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {settings?.serper_api_key?.source === "database" && (
              <button
                type="button"
                onClick={() => handleClearDbKey("serper_api_key")}
                disabled={saving}
                title="Clear SQLite override and revert to .env"
                className="rounded-xl border border-[#E2ECE2] bg-white p-2 text-[#475569] transition hover:bg-[#FFFBEB] hover:text-[#D97706]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>

        {/* GEMINI_API_KEY Card */}
        <section className="flex flex-col justify-between rounded-2xl border border-[#E2ECE2] bg-white p-5 shadow-card">
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ECFDF3] text-[#65A30D]">
                  <KeyRound className="h-4 w-4" />
                </span>
                <span className="text-xs font-bold text-[#0F172A]">
                  GEMINI_API_KEY
                </span>
              </div>
              <SourceBadge status={settings?.gemini_api_key} />
            </div>

            {settings?.gemini_api_key?.masked_value && (
              <div className="mb-3 font-mono-num text-[11px] text-[#475569]">
                Current: {settings.gemini_api_key.masked_value}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <input
                type={showGemini ? "text" : "password"}
                value={geminiInput}
                onChange={(e) => setGeminiInput(e.target.value)}
                placeholder="Enter new Gemini key..."
                className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] py-2 pl-3 pr-9 text-xs text-[#0F172A] placeholder-[#475569]/65 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
              />
              <button
                type="button"
                onClick={() => setShowGemini((prev) => !prev)}
                aria-label="Toggle Gemini key visibility"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A]"
              >
                {showGemini ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {settings?.gemini_api_key?.source === "database" && (
              <button
                type="button"
                onClick={() => handleClearDbKey("gemini_api_key")}
                disabled={saving}
                title="Clear SQLite override and revert to .env"
                className="rounded-xl border border-[#E2ECE2] bg-white p-2 text-[#475569] transition hover:bg-[#FFFBEB] hover:text-[#D97706]"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </section>
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={saving || (!serperInput.trim() && !geminiInput.trim())}
          className="inline-flex items-center gap-2 rounded-full bg-[#16A34A] px-5 py-2.5 text-xs font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#65A30D] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Save className="h-3.5 w-3.5" />
          <span>Save API Keys</span>
        </button>
      </div>
    </form>
  );
}
