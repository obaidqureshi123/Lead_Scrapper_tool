const API_BASE = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : "/api";
const TOKEN_STORAGE_KEY = "leadpulse_token";

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.quotaReached = status === 429 || Boolean(data?.quota_reached);
  }
}

let unauthorizedHandler = null;
export function setUnauthorizedHandler(fn) {
  unauthorizedHandler = fn;
}

async function request(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    if (Array.isArray(data?.detail) && data.detail.length > 0) {
      message = data.detail.map((item) => item.msg || String(item)).join("; ");
    } else if (typeof data?.detail === "string") {
      message = data.detail;
    } else if (typeof data?.message === "string") {
      message = data.message;
    }

    const isDisabledAccount =
      response.status === 403 && message.toLowerCase().includes("disabled");

    if (
      (response.status === 401 || isDisabledAccount) &&
      !path.startsWith("/auth/login") &&
      !path.startsWith("/auth/signup")
    ) {
      if (unauthorizedHandler) {
        unauthorizedHandler(message);
      }
    }

    throw new ApiError(message, response.status, data);
  }

  return data;
}

export const api = {
  // Auth
  signup: (payload) =>
    request("/auth/signup", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  login: (payload) =>
    request("/auth/login", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  getMe: () => request("/auth/me"),

  // Workspace (User & Admin)
  getOverview: () => request("/overview"),

  createUserSkill: (payload) =>
    request("/skills", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  deleteUserSkill: (skillId) =>
    request(`/skills/${skillId}`, {
      method: "DELETE",
    }),

  getLeads: ({ platform, dateRange, minScore, skillId, location, q }) => {
    const params = new URLSearchParams();
    if (platform) params.set("platform", platform);
    if (dateRange) params.set("date_range", dateRange);
    if (minScore !== undefined) params.set("min_score", String(minScore));
    if (skillId) params.set("skill_id", String(skillId));
    if (location) params.set("location", location);
    if (q) params.set("q", q);
    return request(`/leads?${params.toString()}`);
  },

  getLeadsHistory: (q = "", owner = "mine") => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (owner) params.set("owner", owner);
    return request(`/leads/history?${params.toString()}`);
  },

  deleteLead: (leadId) =>
    request(`/leads/${leadId}`, {
      method: "DELETE",
    }),

  scrapeSkill: (skillId, dateRange = "7d", platform = "All", location = "") =>
    request(`/scrape/${skillId}`, {
      method: "POST",
      body: JSON.stringify({
        time_filter: dateRange,
        platform,
        location: location?.trim() || null,
      }),
    }),

  // Admin
  getAdminDashboard: () => request("/admin/dashboard"),

  updateAdminSettings: (payload) =>
    request("/admin/settings", {
      method: "PUT",
      body: JSON.stringify(payload),
    }),

  getAdminUsers: (q = "") => {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    return request(`/admin/users?${params.toString()}`);
  },

  updateUserCredits: (userId, dailyCreditLimit) =>
    request(`/admin/users/${userId}/credits`, {
      method: "PATCH",
      body: JSON.stringify({ daily_credit_limit: dailyCreditLimit }),
    }),

  updateUserStatus: (userId, status) =>
    request(`/admin/users/${userId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
};
