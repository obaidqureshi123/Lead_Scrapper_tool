import { createContext, useCallback, useContext, useEffect, useState } from "react";

import {
  api,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from "../api/client";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authBanner, setAuthBanner] = useState("");

  const logout = useCallback((notice = "") => {
    setStoredToken(null);
    setUser(null);
    if (notice) {
      setAuthBanner(notice);
    }
  }, []);

  useEffect(() => {
    setUnauthorizedHandler((msg) => {
      logout(msg || "Your session has ended. Please log in again.");
    });
    return () => setUnauthorizedHandler(null);
  }, [logout]);

  const refreshMe = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUser(null);
      setBooting(false);
      return;
    }
    try {
      const me = await api.getMe();
      setUser(me);
    } catch (err) {
      setStoredToken(null);
      setUser(null);
      if (err?.status === 403 && err?.message) {
        setAuthBanner(err.message);
      }
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (identifier, password) => {
    setAuthBanner("");
    const res = await api.login({ identifier, password });
    setStoredToken(res.access_token);
    setUser(res.user);
    return res.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        booting,
        authBanner,
        setAuthBanner,
        login,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
