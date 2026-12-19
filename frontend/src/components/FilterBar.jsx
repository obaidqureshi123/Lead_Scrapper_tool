import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Globe, MapPin, Search, X } from "lucide-react";

import { PLATFORM_GROUPS } from "../constants/platforms";

const DATE_OPTIONS = [
  { value: "12h", label: "12h" },
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
  { value: "30d", label: "30d" },
  { value: "all", label: "All" },
];
const SCORE_OPTIONS = [
  { value: 75, label: "75%+" },
  { value: 85, label: "85%+" },
  { value: 90, label: "90%+" },
];

export default function FilterBar({ filters, onChange, totalCount }) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [platformSearch, setPlatformSearch] = useState("");
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setDropdownOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === "Escape") setDropdownOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  const queryLower = platformSearch.trim().toLowerCase();
  const filteredGroups = PLATFORM_GROUPS.map((group) => ({
    ...group,
    platforms: group.platforms.filter((p) =>
      p.toLowerCase().includes(queryLower)
    ),
  })).filter((group) => group.platforms.length > 0);

  const selectedLabel =
    !filters.platform || filters.platform === "All"
      ? "All Platforms"
      : filters.platform;

  const handleSelectPlatform = (value) => {
    onChange({ platform: value });
    setDropdownOpen(false);
    setPlatformSearch("");
  };

  return (
    <section className="rounded-2xl border border-[#E2ECE2] bg-white px-4 py-3 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        {/* Single Compact Searchable/Grouped Platform Dropdown */}
        <div className="relative shrink-0" ref={dropdownRef}>
          <button
            type="button"
            onClick={() => setDropdownOpen((prev) => !prev)}
            aria-haspopup="listbox"
            aria-expanded={dropdownOpen}
            className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
              filters.platform !== "All"
                ? "border-[#16A34A] bg-[#ECFDF3] text-[#166534]"
                : "border-[#E2ECE2] bg-[#F8FAF7] text-[#0F172A] hover:border-[#16A34A]"
            }`}
          >
            <Globe className="h-3.5 w-3.5 text-[#65A30D]" />
            <span className="max-w-[140px] truncate">{selectedLabel}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 text-[#475569] transition-transform ${
                dropdownOpen ? "rotate-180" : ""
              }`}
            />
          </button>

          {dropdownOpen && (
            <div className="absolute left-0 z-40 mt-2 w-72 overflow-hidden rounded-2xl border border-[#E2ECE2] bg-white shadow-lg">
              <div className="border-b border-[#E2ECE2] bg-[#F8FAF7] p-2.5">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#475569]" />
                  <input
                    type="text"
                    autoFocus
                    value={platformSearch}
                    onChange={(e) => setPlatformSearch(e.target.value)}
                    placeholder="Filter 23 platforms..."
                    className="w-full rounded-lg border border-[#E2ECE2] bg-white py-1.5 pl-8 pr-2.5 text-xs text-[#0F172A] placeholder-[#475569]/65 focus:border-[#16A34A] focus:outline-none focus:ring-1 focus:ring-[#16A34A]"
                  />
                </div>
              </div>

              <div className="max-h-72 overflow-y-auto p-1.5" role="listbox">
                {(!queryLower || "all platforms".includes(queryLower)) && (
                  <button
                    type="button"
                    onClick={() => handleSelectPlatform("All")}
                    className={`mb-1 flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition ${
                      filters.platform === "All"
                        ? "bg-[#ECFDF3] font-semibold text-[#166534]"
                        : "font-medium text-[#0F172A] hover:bg-[#F0FDF4]"
                    }`}
                  >
                    <span>All Platforms (23)</span>
                    {filters.platform === "All" && (
                      <Check className="h-3.5 w-3.5 text-[#65A30D]" />
                    )}
                  </button>
                )}

                {filteredGroups.length === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-[#475569]">
                    No matching platform
                  </div>
                ) : (
                  filteredGroups.map((group) => (
                    <div key={group.category} className="mt-1.5">
                      <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#475569]/80">
                        {group.category}
                      </div>
                      {group.platforms.map((platform) => {
                        const active = filters.platform === platform;
                        return (
                          <button
                            key={platform}
                            type="button"
                            onClick={() => handleSelectPlatform(platform)}
                            className={`flex w-full items-center justify-between rounded-xl px-3 py-1.5 text-left text-xs transition ${
                              active
                                ? "bg-[#ECFDF3] font-semibold text-[#166534]"
                                : "text-[#0F172A] hover:bg-[#F0FDF4]"
                            }`}
                          >
                            <span>{platform}</span>
                            {active && (
                              <Check className="h-3.5 w-3.5 text-[#65A30D]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Date Segmented Control (12h, 24h, 7d, 30d, All) */}
        <div className="flex shrink-0 items-center rounded-full border border-[#E2ECE2] bg-[#F0FDF4] p-0.5">
          {DATE_OPTIONS.map((opt) => {
            const active = filters.dateRange === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => onChange({ dateRange: opt.value })}
                className={`rounded-full px-2.5 py-1 text-xs transition ${
                  active
                    ? "bg-white font-semibold text-[#0F172A] shadow-sm"
                    : "font-medium text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* Score Dropdown */}
        <select
          aria-label="Minimum Match Score"
          value={filters.minScore}
          onChange={(e) => onChange({ minScore: Number(e.target.value) })}
          className="shrink-0 rounded-full border border-[#E2ECE2] bg-[#F8FAF7] px-3 py-1.5 text-xs font-semibold text-[#0F172A] tabular-nums focus:border-[#16A34A] focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
        >
          {SCORE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>

        {/* Location Filter Input */}
        <div className="relative min-w-[200px] flex-1">
          <MapPin className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#65A30D]" />
          <input
            type="text"
            value={filters.location}
            onChange={(e) => onChange({ location: e.target.value })}
            placeholder="City / Area (e.g., Brampton, ON) — blank = Worldwide"
            className="w-full rounded-full border border-[#E2ECE2] bg-[#F8FAF7] py-1.5 pl-8 pr-7 text-xs text-[#0F172A] placeholder-[#475569]/65 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
          />
          {filters.location && (
            <button
              type="button"
              onClick={() => onChange({ location: "" })}
              aria-label="Clear location"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-[#475569] hover:bg-[#F0FDF4] hover:text-[#0F172A]"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Keyword Search Input */}
        <div className="relative min-w-[160px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#475569]" />
          <input
            type="text"
            value={filters.q}
            onChange={(e) => onChange({ q: e.target.value })}
            placeholder="Search leads..."
            className="w-full rounded-full border border-[#E2ECE2] bg-[#F8FAF7] py-1.5 pl-8 pr-3 text-xs text-[#0F172A] placeholder-[#475569]/70 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
          />
        </div>

        {/* Total Count */}
        <span className="shrink-0 rounded-full bg-[#F0FDF4] px-3 py-1 font-mono-num text-xs font-semibold text-[#166534]">
          {totalCount} {totalCount === 1 ? "lead" : "leads"}
        </span>
      </div>
    </section>
  );
}
