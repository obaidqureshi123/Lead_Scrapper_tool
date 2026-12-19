import { ArrowUpRight, Download, Search, Trash2 } from "lucide-react";

function escapeCsv(value) {
  const str = String(value ?? "");
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function VerifiedLeadsTable({
  leads,
  isAdmin = false,
  ownerFilter = "mine",
  onOwnerFilterChange,
  searchQuery,
  onSearchChange,
  onDeleteLead,
}) {
  const handleExportCsv = () => {
    if (!leads.length) return;
    const headers = [
      "ID",
      "Status",
      "Client Name",
      "Company",
      "Skill",
      "Platform",
      "Match Score",
      "Phone",
      "Email",
      "LinkedIn URL",
      "Website URL",
      "Post Date",
      "Requirement Summary",
      "Post URL",
    ];
    const rows = leads.map((lead) =>
      [
        lead.id,
        lead.is_archived ? "Archived" : "Active",
        lead.client_name,
        lead.company_name || "",
        lead.skill_name,
        lead.platform,
        `${lead.match_score}%`,
        lead.contact_phone || "",
        lead.contact_email || "",
        lead.linkedin_url || "",
        lead.website_url || "",
        lead.post_date,
        lead.requirement_summary,
        lead.post_url,
      ]
        .map(escapeCsv)
        .join(",")
    );
    const csvContent = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "verified_leads.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2ECE2] bg-white px-5 py-3.5 shadow-card">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#475569]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search client, company, phone, email..."
            className="w-full rounded-full border border-[#E2ECE2] bg-[#F8FAF7] py-2 pl-9 pr-3 text-xs text-[#0F172A] placeholder-[#475569]/65 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
          />
        </div>

        <div className="flex items-center gap-3">
          {isAdmin && onOwnerFilterChange && (
            <select
              aria-label="Filter leads by owner"
              value={ownerFilter}
              onChange={(e) => onOwnerFilterChange(e.target.value)}
              className="rounded-full border border-[#E2ECE2] bg-[#F8FAF7] px-3 py-1.5 text-xs font-semibold text-[#0F172A] focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
            >
              <option value="mine">My Leads (Admin)</option>
              <option value="all">All Users</option>
            </select>
          )}
          <span className="font-mono-num text-xs font-semibold text-[#475569]">
            {leads.length} {leads.length === 1 ? "lead" : "leads"}
          </span>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={leads.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E2ECE2] bg-[#F0FDF4] px-4 py-2 text-xs font-semibold text-[#166534] transition hover:border-[#16A34A] hover:bg-[#ECFDF3] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Full-width table */}
      <div className="overflow-x-auto rounded-2xl border border-[#E2ECE2] bg-white shadow-card">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="bg-[#F0FDF4] text-[11px] font-bold uppercase tracking-wider text-[#166534]">
              <th className="px-4 py-3.5">Client</th>
              {isAdmin && <th className="px-4 py-3.5">Owner</th>}
              <th className="px-4 py-3.5">Company</th>
              <th className="px-4 py-3.5">Skill &amp; Platform</th>
              <th className="px-4 py-3.5">Match %</th>
              <th className="px-4 py-3.5">Phone</th>
              <th className="px-4 py-3.5">Email</th>
              <th className="px-4 py-3.5">Requirement Summary</th>
              <th className="px-4 py-3.5 text-right">Post URL / Remove</th>
            </tr>
          </thead>
          <tbody>
            {leads.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-5 py-12 text-center text-xs text-[#475569]">
                  No verified leads recorded yet.
                </td>
              </tr>
            ) : (
              leads.map((lead) => (
                <tr
                  key={lead.id}
                  className="border-t border-[#E2ECE2] text-xs transition hover:bg-[#F0FDF4]/50"
                >
                  <td className="px-4 py-3.5 font-semibold text-[#0F172A]">
                    <div className="flex items-center gap-1.5">
                      <span>{lead.client_name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          lead.is_archived
                            ? "bg-[#FFFBEB] text-[#D97706]"
                            : "bg-[#ECFDF3] text-[#166534]"
                        }`}
                      >
                        {lead.is_archived ? "Archived" : "Active"}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[11px] font-normal text-[#475569]">
                      {lead.post_date}
                    </div>
                  </td>
                  {isAdmin && (
                    <td className="px-4 py-3.5 font-mono-num text-[11px] text-[#475569]">
                      @{lead.owner_username || "admin"}
                    </td>
                  )}
                  <td className="px-4 py-3.5 text-[#0F172A]">
                    {lead.company_name || (
                      <span className="italic text-[#475569]/60">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-[#0F172A]">{lead.skill_name}</div>
                    <div className="text-[11px] text-[#475569]">{lead.platform}</div>
                  </td>
                  <td className="px-4 py-3.5">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 font-mono-num text-[11px] font-bold ${
                        lead.match_score >= 85
                          ? "bg-[#16A34A] text-[#0F172A]"
                          : "bg-[#FFFBEB] text-[#D97706]"
                      }`}
                    >
                      {lead.match_score}%
                    </span>
                  </td>
                  <td className="px-4 py-3.5 font-mono-num text-[#0F172A]">
                    {lead.contact_phone || (
                      <span className="font-sans italic text-[#475569]/60">Not listed</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    {lead.contact_email ? (
                      <a
                        href={`mailto:${lead.contact_email}`}
                        className="font-medium text-[#166534] underline decoration-[#16A34A] underline-offset-2"
                      >
                        {lead.contact_email}
                      </a>
                    ) : lead.linkedin_url ? (
                      <a
                        href={lead.linkedin_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-medium text-[#166534] underline decoration-[#16A34A] underline-offset-2"
                      >
                        LinkedIn ↗
                      </a>
                    ) : (
                      <span className="italic text-[#475569]/60">Not listed</span>
                    )}
                  </td>
                  <td className="max-w-xs px-4 py-3.5 text-[#475569]">
                    {lead.requirement_summary}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <a
                        href={lead.post_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={lead.post_url}
                        className="inline-flex items-center gap-1 rounded-full bg-[#ECFDF3] px-2.5 py-1 text-[11px] font-semibold text-[#166534] transition hover:bg-[#16A34A] hover:text-[#0F172A]"
                      >
                        <span>Post</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteLead(lead.id)}
                        title="Remove lead permanently"
                        className="inline-flex items-center gap-1 rounded-full border border-[#F59E0B] bg-[#FFFBEB] px-2.5 py-1 text-[11px] font-semibold text-[#D97706] transition hover:bg-[#F59E0B]"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
