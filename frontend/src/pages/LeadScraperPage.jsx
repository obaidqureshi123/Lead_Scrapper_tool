import { useCallback, useEffect, useState } from "react";
import { Inbox, Loader2 } from "lucide-react";

import { api } from "../api/client";
import AppShell from "../components/AppShell";
import FilterBar from "../components/FilterBar";
import LeadCard from "../components/LeadCard";
import SkillBar from "../components/SkillBar";

function formatFriendlyError(err, fallback) {
  if (!err) return fallback;
  if (err.status >= 500) {
    return "Live search service encountered a temporary issue. Please try again shortly.";
  }
  return err.message || fallback;
}

export default function LeadScraperPage() {
  const [overview, setOverview] = useState({ credits: null, skills: [] });
  const [selectedSkillId, setSelectedSkillId] = useState(null);
  const [leads, setLeads] = useState([]);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [scrapingSkillId, setScrapingSkillId] = useState(null);
  const [quotaAlert, setQuotaAlert] = useState("");
  const [statusNotice, setStatusNotice] = useState(null);

  const [filters, setFilters] = useState({
    platform: "All",
    dateRange: "7d",
    minScore: 75,
    location: "",
    q: "",
  });

  const loadOverview = useCallback(async () => {
    try {
      const data = await api.getOverview();
      setOverview(data);
      setSelectedSkillId((prev) => {
        if (prev && data.skills.some((s) => s.id === prev)) return prev;
        return data.skills.length > 0 ? data.skills[0].id : null;
      });
    } catch (err) {
      setStatusNotice({
        type: "error",
        message: formatFriendlyError(err, "Unable to refresh daily credit status."),
      });
    }
  }, []);

  const loadLeads = useCallback(async () => {
    if (!selectedSkillId) {
      setLeads([]);
      setLoadingFeed(false);
      return;
    }
    setLoadingFeed(true);
    try {
      const data = await api.getLeads({
        ...filters,
        skillId: selectedSkillId,
      });
      setLeads(data);
    } catch (err) {
      setStatusNotice({
        type: "error",
        message: formatFriendlyError(err, "Unable to load verified leads right now."),
      });
    } finally {
      setLoadingFeed(false);
    }
  }, [filters, selectedSkillId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadLeads();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadLeads]);

  const handleFilterChange = (patch) => {
    setFilters((prev) => ({ ...prev, ...patch }));
  };

  const handleAddSkill = async (payload) => {
    setQuotaAlert("");
    setStatusNotice(null);
    try {
      const updated = await api.createUserSkill(payload);
      setOverview(updated);
      const added = updated.skills.find(
        (s) => s.name.toLowerCase() === payload.name.toLowerCase()
      );
      if (added) setSelectedSkillId(added.id);
      setStatusNotice({
        type: "success",
        message: `Added skill "${payload.name}" and balanced your daily credits.`,
      });
      return true;
    } catch (err) {
      setStatusNotice({
        type: "error",
        message: formatFriendlyError(err, "Unable to add skill."),
      });
      return false;
    }
  };

  const handleDeleteSkill = async (skill) => {
    setQuotaAlert("");
    setStatusNotice(null);
    try {
      const updated = await api.deleteUserSkill(skill.id);
      setOverview(updated);
      if (selectedSkillId === skill.id) {
        setSelectedSkillId(updated.skills[0]?.id ?? null);
      }
      setStatusNotice({
        type: "success",
        message: `Removed "${skill.name}" and rebalanced remaining skills.`,
      });
    } catch (err) {
      setStatusNotice({
        type: "error",
        message: formatFriendlyError(err, "Unable to remove skill."),
      });
    }
  };

  const handleScrape = async (skill) => {
    setQuotaAlert("");
    setStatusNotice(null);
    setSelectedSkillId(skill.id);
    setScrapingSkillId(skill.id);

    try {
      const result = await api.scrapeSkill(
        skill.id,
        filters.dateRange,
        filters.platform,
        filters.location
      );
      setOverview((prev) => ({
        credits: result.credits,
        skills: prev.skills.map((s) => (s.id === result.skill.id ? result.skill : s)),
      }));

      const freshFeed = await api.getLeads({
        ...filters,
        skillId: skill.id,
      });
      setLeads(freshFeed);

      const savedCount = result.verified_saved_count;
      const archivedCount = result.archived_previous_count || 0;
      if (savedCount > 0) {
        const msg = `Found ${savedCount} new valid client ${
          savedCount === 1 ? "lead" : "leads"
        } for ${skill.name}${
          archivedCount > 0
            ? ` (${archivedCount} previous ${
                archivedCount === 1 ? "lead" : "leads"
              } archived to Leads History)`
            : ""
        }.`;
        setStatusNotice({ type: "success", message: msg });
      } else {
        setStatusNotice({
          type: "info",
          message: "No new valid leads found right now; previous leads remain visible.",
        });
      }
    } catch (err) {
      if (err.quotaReached) {
        setQuotaAlert(
          "Daily search limit reached for today. Please try again tomorrow or contact your administrator."
        );
        loadOverview();
      } else {
        setStatusNotice({
          type: "error",
          message: formatFriendlyError(
            err,
            "Could not complete live search right now. Please try again shortly."
          ),
        });
        loadOverview();
      }
    } finally {
      setScrapingSkillId(null);
    }
  };

  const selectedSkill = overview.skills.find((s) => s.id === selectedSkillId);

  return (
    <AppShell
      title="Lead Scraper"
      credits={overview.credits}
      activeLocation={filters.location.trim()}
      onClearLocation={() => handleFilterChange({ location: "" })}
    >
      <SkillBar
        skills={overview.skills}
        credits={overview.credits}
        selectedSkillId={selectedSkillId}
        scrapingSkillId={scrapingSkillId}
        quotaAlert={quotaAlert}
        statusNotice={statusNotice}
        onScrape={handleScrape}
        onAddSkill={handleAddSkill}
        onDeleteSkill={handleDeleteSkill}
        onDismissAlert={() => {
          setQuotaAlert("");
          setStatusNotice(null);
        }}
      />

      <FilterBar
        filters={filters}
        onChange={handleFilterChange}
        totalCount={leads.length}
      />

      {loadingFeed ? (
        <div className="flex items-center justify-center rounded-2xl border border-[#E2ECE2] bg-white py-16 text-xs font-medium text-[#475569] shadow-card">
          <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#65A30D]" />
          <span>Loading verified buyer leads...</span>
        </div>
      ) : leads.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-[#E2ECE2] bg-white px-6 py-16 text-center shadow-card">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#ECFDF3] text-[#65A30D]">
            <Inbox className="h-5 w-5" />
          </div>
          <h3 className="text-sm font-bold text-[#0F172A]">
            No active valid leads for {selectedSkill ? selectedSkill.name : "this skill"} yet
          </h3>
          <p className="mt-1 max-w-md text-xs text-[#475569]">
            Click a skill button above to launch the dual-researcher pipeline and extract verified buyers with direct contact info.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {leads.map((lead) => (
            <LeadCard key={lead.id} lead={lead} />
          ))}
        </div>
      )}
    </AppShell>
  );
}
