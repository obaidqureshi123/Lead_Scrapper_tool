import { useState } from "react";
import {
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  Globe,
  Linkedin,
  Mail,
  Phone,
} from "lucide-react";

export default function LeadCard({ lead }) {
  const [copiedField, setCopiedField] = useState(null);

  const handleCopy = async (field, value) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 1600);
    } catch {
      setCopiedField(null);
    }
  };

  const isHighMatch = lead.match_score >= 85;
  const hasDirectPhoneOrEmail = Boolean(lead.contact_phone || lead.contact_email);

  return (
    <article className="flex flex-col justify-between rounded-2xl border border-[#E2ECE2] bg-white p-5 shadow-card transition hover:border-[#16A34A]">
      <div>
        {/* Top Row: Client Name + Company Name + Platform/Skill Tags on left; Match Score on right */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="truncate text-sm font-bold text-[#0F172A]">
                {lead.client_name}
              </h3>
              {lead.company_name && (
                <span className="inline-flex items-center gap-1 rounded-full border border-[#E2ECE2] bg-[#F8FAF7] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
                  <Building2 className="h-3 w-3 text-[#65A30D]" />
                  <span className="max-w-[140px] truncate">{lead.company_name}</span>
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                {lead.platform}
              </span>
              <span className="rounded-full bg-[#ECFDF3] px-2.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                {lead.skill_name}
              </span>
              {lead.location && (
                <span className="rounded-full bg-[#FFFBEB] px-2.5 py-0.5 text-[11px] font-semibold text-[#D97706]">
                  {lead.location}
                </span>
              )}
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full px-2.5 py-1 font-mono-num text-xs font-bold ${
              isHighMatch
                ? "bg-[#16A34A] text-[#0F172A]"
                : "bg-[#FFFBEB] text-[#D97706]"
            }`}
          >
            {lead.match_score}% Match
          </span>
        </div>

        {/* Middle: 2-line clear requirement summary */}
        <p className="mt-3.5 line-clamp-2 text-xs leading-relaxed text-[#475569]">
          {lead.requirement_summary}
        </p>

        {/* Structured Contact Grid: Phone / WhatsApp & Email */}
        <div className="mt-3.5 space-y-2 rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] p-2.5">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {/* Phone / WhatsApp */}
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <Phone className="h-3.5 w-3.5 shrink-0 text-[#65A30D]" />
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wide text-[#475569]">
                    Phone / WhatsApp
                  </span>
                  {lead.contact_phone ? (
                    <span className="block truncate font-mono-num text-xs font-semibold text-[#0F172A]">
                      {lead.contact_phone}
                    </span>
                  ) : (
                    <span className="block text-xs italic text-[#475569]/70">
                      Not listed
                    </span>
                  )}
                </div>
              </div>
              {lead.contact_phone && (
                <button
                  type="button"
                  onClick={() => handleCopy("phone", lead.contact_phone)}
                  title="Copy phone number"
                  className="shrink-0 rounded-md p-1 text-[#166534] transition hover:bg-[#ECFDF3]"
                >
                  {copiedField === "phone" ? (
                    <Check className="h-3.5 w-3.5 text-[#65A30D]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </div>

            {/* Email */}
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#65A30D]" />
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold uppercase tracking-wide text-[#475569]">
                    Email
                  </span>
                  {lead.contact_email ? (
                    <a
                      href={`mailto:${lead.contact_email}`}
                      className="block truncate text-xs font-semibold text-[#166534] underline decoration-[#16A34A] underline-offset-2 hover:text-[#65A30D]"
                    >
                      {lead.contact_email}
                    </a>
                  ) : (
                    <span className="block text-xs italic text-[#475569]/70">
                      Not listed
                    </span>
                  )}
                </div>
              </div>
              {lead.contact_email && (
                <button
                  type="button"
                  onClick={() => handleCopy("email", lead.contact_email)}
                  title="Copy email address"
                  className="shrink-0 rounded-md p-1 text-[#166534] transition hover:bg-[#ECFDF3]"
                >
                  {copiedField === "email" ? (
                    <Check className="h-3.5 w-3.5 text-[#65A30D]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Direct Contact Path Fallback: LinkedIn / Website */}
          {(lead.linkedin_url || lead.website_url || !hasDirectPhoneOrEmail) && (
            <div className="flex flex-wrap items-center gap-2 px-0.5 pt-0.5">
              {lead.linkedin_url && (
                <a
                  href={lead.linkedin_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-[#E2ECE2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#166534] transition hover:border-[#16A34A] hover:bg-[#ECFDF3]"
                >
                  <Linkedin className="h-3 w-3 text-[#65A30D]" />
                  <span>LinkedIn Profile</span>
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              )}
              {lead.website_url && (
                <a
                  href={lead.website_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-full border border-[#E2ECE2] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#166534] transition hover:border-[#16A34A] hover:bg-[#ECFDF3]"
                >
                  <Globe className="h-3 w-3 text-[#65A30D]" />
                  <span>Website</span>
                  <ArrowUpRight className="h-3 w-3" />
                </a>
              )}
              {!hasDirectPhoneOrEmail && !lead.linkedin_url && !lead.website_url && (
                <span className="text-[11px] font-medium text-[#475569]">
                  Direct contact via original post link below
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Row: Date on left + View Original Post on right */}
      <div className="mt-4 flex items-center justify-between gap-2 pt-1">
        <span className="text-xs font-medium text-[#475569]">
          {lead.post_date}
        </span>

        <a
          href={lead.post_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 rounded-full bg-[#16A34A] px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] transition hover:bg-[#65A30D]"
        >
          <span>View Original Post</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
}
