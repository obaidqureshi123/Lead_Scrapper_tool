import { useState } from "react";
import { NavLink } from "react-router-dom";
import {
  Activity,
  Globe2,
  KeyRound,
  List,
  LogOut,
  MapPin,
  Menu,
  Radar,
  SlidersHorizontal,
  Users,
  X,
  Zap,
} from "lucide-react";

import { useAuth } from "../context/AuthContext";

const USER_NAV = [
  { to: "/", label: "Lead Scraper", icon: Radar, end: true },
  { to: "/skills", label: "Skills & Credits", icon: SlidersHorizontal },
  { to: "/history", label: "Leads History", icon: List },
];

const ADMIN_MAIN_NAV = [
  { to: "/", label: "Lead Scraper", icon: Radar, end: true },
  { to: "/history", label: "Leads History", icon: List },
];

const ADMIN_PANEL_NAV = [
  { to: "/admin/accounts", label: "Accounts", icon: Users },
  { to: "/admin/api", label: "API Settings", icon: KeyRound },
];

function SidebarItem({ item, onClick }) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onClick}
      className={({ isActive }) =>
        `relative flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs transition-all ${
          isActive
            ? "bg-[#ECFDF3] font-semibold text-[#166534]"
            : "font-medium text-[#475569] hover:bg-[#F0FDF4] hover:text-[#0F172A]"
        }`
      }
    >
      {({ isActive }) => (
        <>
          {isActive && (
            <span className="absolute bottom-1.5 left-0 top-1.5 w-1 rounded-r-full bg-[#16A34A]" />
          )}
          <Icon
            className={`h-4 w-4 shrink-0 ${
              isActive ? "text-[#65A30D]" : "text-[#475569]"
            }`}
          />
          <span>{item.label}</span>
        </>
      )}
    </NavLink>
  );
}

export default function AppShell({
  title,
  credits,
  activeLocation = "",
  onClearLocation,
  children,
}) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isAdmin = user?.role === "admin";
  const remaining = credits?.total_remaining_today ?? user?.remaining_today ?? 0;
  const total = credits?.daily_total_credits ?? user?.daily_credit_limit ?? 80;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white">
      {/* Brand Header */}
      <div className="flex h-[60px] items-center justify-between border-b border-[#E2ECE2] px-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#E2ECE2] bg-[#ECFDF3] text-[#65A30D]">
            <Activity className="h-4 w-4" />
          </span>
          <span className="text-sm font-bold tracking-tight text-[#0F172A]">
            LeadPulse B2B
          </span>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation"
          className="rounded-lg p-1 text-[#475569] hover:bg-[#F0FDF4] lg:hidden"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Role-Scoped Navigation */}
      <nav className="flex-1 space-y-6 px-3 py-5">
        {isAdmin ? (
          <>
            <div className="space-y-1">
              {ADMIN_MAIN_NAV.map((item) => (
                <SidebarItem
                  key={item.to}
                  item={item}
                  onClick={() => setMobileOpen(false)}
                />
              ))}
            </div>
            <div>
              <div className="mb-2 px-3.5 text-[10px] font-bold uppercase tracking-wider text-[#475569]/75">
                ADMIN PANEL
              </div>
              <div className="space-y-1">
                {ADMIN_PANEL_NAV.map((item) => (
                  <SidebarItem
                    key={item.to}
                    item={item}
                    onClick={() => setMobileOpen(false)}
                  />
                ))}
              </div>
            </div>
          </>
        ) : (
          <div className="space-y-1">
            {USER_NAV.map((item) => (
              <SidebarItem
                key={item.to}
                item={item}
                onClick={() => setMobileOpen(false)}
              />
            ))}
          </div>
        )}
      </nav>

      {/* Signed-in User Card & Sign Out */}
      <div className="border-t border-[#E2ECE2] p-3.5">
        <div className="mb-2.5 rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs font-bold text-[#0F172A]">
              {user?.full_name}
            </span>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                isAdmin
                  ? "bg-[#FFFBEB] text-[#D97706]"
                  : "bg-[#ECFDF3] text-[#166534]"
              }`}
            >
              {isAdmin ? "Admin" : "User"}
            </span>
          </div>
          <div className="mt-0.5 truncate font-mono-num text-[11px] text-[#475569]">
            @{user?.username}
          </div>
        </div>

        <button
          type="button"
          onClick={() => logout("")}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#E2ECE2] bg-white py-2 text-xs font-semibold text-[#475569] transition hover:border-[#F59E0B] hover:bg-[#FFFBEB] hover:text-[#D97706]"
        >
          <LogOut className="h-3.5 w-3.5" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAF7] text-[#0F172A]">
      {/* Desktop Fixed Sidebar (240px) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block lg:w-60 lg:border-r lg:border-[#E2ECE2]">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0F172A]/30 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-50 w-60 border-r border-[#E2ECE2] bg-white shadow-lg">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="lg:pl-60">
        {/* Minimal Top Header (60px) */}
        <header className="sticky top-0 z-20 flex h-[60px] items-center justify-between border-b border-[#E2ECE2] bg-white/95 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
              className="rounded-lg border border-[#E2ECE2] bg-[#F8FAF7] p-1.5 text-[#0F172A] hover:bg-[#F0FDF4] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="text-base font-bold tracking-tight text-[#0F172A]">
              {title}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {activeLocation ? (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#16A34A] bg-[#ECFDF3] px-3 py-1 text-xs font-semibold text-[#166534]">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#65A30D]" />
                <span className="max-w-[180px] truncate">{activeLocation}</span>
                <span className="hidden text-[10px] font-medium opacity-70 sm:inline">
                  Active Filter
                </span>
                {onClearLocation && (
                  <button
                    type="button"
                    onClick={onClearLocation}
                    aria-label="Clear location filter"
                    title="Clear location (switch to Worldwide)"
                    className="rounded-full p-0.5 text-[#166534] transition hover:bg-white/80"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ) : (
              <div
                className="inline-flex items-center gap-1.5 rounded-full border border-[#E2ECE2] bg-[#F8FAF7] px-3 py-1 text-xs font-semibold text-[#475569]"
                title="Worldwide search is active"
              >
                <Globe2 className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                <span>Worldwide</span>
              </div>
            )}

            <div
              className="inline-flex items-center gap-1.5 rounded-full border border-[#FDE047] bg-[#FFFBEB] px-3 py-1 text-xs font-semibold text-[#D97706]"
              title={
                credits?.last_reset_date
                  ? `Last daily reset: ${credits.last_reset_date}`
                  : "Daily Credits"
              }
            >
              <Zap className="h-3.5 w-3.5 fill-[#F59E0B] text-[#D97706]" />
              <span className="font-mono-num font-bold">
                {remaining}/{total}
              </span>
              <span>left</span>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="mx-auto max-w-6xl space-y-6 p-6">{children}</main>
      </div>
    </div>
  );
}
