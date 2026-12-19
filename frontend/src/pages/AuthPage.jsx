import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  Building2,
} from "lucide-react";

import { api } from "../api/client";
import { useAuth } from "../context/AuthContext";

export default function AuthPage() {
  const { login, authBanner, setAuthBanner } = useAuth();
  const [mode, setMode] = useState("login"); // "login" | "signup"

  // Login state
  const [identifier, setIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Signup state
  const [fullName, setFullName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [showSignupPw, setShowSignupPw] = useState(false);
  const [createdAccount, setCreatedAccount] = useState(null);
  const [copiedUsername, setCopiedUsername] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMsg("");
    setAuthBanner("");
    if (nextMode === "signup") {
      setCreatedAccount(null);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setAuthBanner("");
    setSubmitting(true);
    try {
      await login(identifier.trim(), loginPassword);
    } catch (err) {
      setErrorMsg(err.message || "Unable to sign in.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setAuthBanner("");
    setSubmitting(true);
    try {
      const res = await api.signup({
        full_name: fullName.trim(),
        company_name: companyName.trim(),
        email: email.trim(),
        password: signupPassword,
      });
      setCreatedAccount(res);
      setFullName("");
      setCompanyName("");
      setEmail("");
      setSignupPassword("");
    } catch (err) {
      setErrorMsg(err.message || "Unable to create account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyUsername = async () => {
    if (!createdAccount?.username) return;
    try {
      await navigator.clipboard.writeText(createdAccount.username);
      setCopiedUsername(true);
      setTimeout(() => setCopiedUsername(false), 1800);
    } catch {
      setCopiedUsername(false);
    }
  };

  const handleContinueToLogin = () => {
    const uname = createdAccount?.username || "";
    setCreatedAccount(null);
    setIdentifier(uname);
    setLoginPassword("");
    setMode("login");
    setErrorMsg("");
  };

  const activeError = errorMsg || authBanner;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F8FAF7] px-4 py-10 text-[#0F172A]">
      <div className="w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#E2ECE2] bg-[#ECFDF3] text-[#65A30D] shadow-sm">
            <Activity className="h-6 w-6" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            LeadPulse B2B
          </h1>
          <p className="mt-1 text-xs text-[#475569]">
            AI-Verified Buyer Intent &amp; Multi-Platform Lead Scraper
          </p>
        </div>

        {/* Auth Card */}
        <div className="overflow-hidden rounded-2xl border border-[#E2ECE2] bg-white shadow-card">
          <div
            className="h-1.5 w-full"
            style={{ background: "linear-gradient(90deg, #16A34A, #F59E0B)" }}
          />

          <div className="p-6">
            {/* Mode Switcher */}
            {!createdAccount && (
              <div className="mb-5 grid grid-cols-2 rounded-full border border-[#E2ECE2] bg-[#F0FDF4] p-1">
                <button
                  type="button"
                  onClick={() => switchMode("login")}
                  className={`rounded-full py-2 text-xs font-semibold transition ${
                    mode === "login"
                      ? "bg-white text-[#0F172A] shadow-sm"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode("signup")}
                  className={`rounded-full py-2 text-xs font-semibold transition ${
                    mode === "signup"
                      ? "bg-white text-[#0F172A] shadow-sm"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            )}

            {activeError && (
              <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-[#F59E0B] bg-[#FFFBEB] px-3.5 py-2.5 text-xs font-medium text-[#D97706]">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#D97706]" />
                <span>{activeError}</span>
              </div>
            )}

            {/* Confirmation Card after Sign Up */}
            {createdAccount ? (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 text-[#166534]">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#65A30D]" />
                  <h2 className="text-sm font-bold">Your account is ready!</h2>
                </div>

                <p className="text-xs leading-relaxed text-[#475569]">
                  Please copy your generated username below — use this username (or your email) and your password to log in. You start with{" "}
                  <strong className="font-mono-num text-[#0F172A]">
                    {createdAccount.daily_credit_limit} daily credits
                  </strong>
                  .
                </p>

                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#16A34A] bg-[#ECFDF3] px-4 py-3">
                  <div>
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-[#166534]">
                      Generated Username
                    </span>
                    <span className="font-mono-num text-sm font-bold text-[#0F172A]">
                      {createdAccount.username}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyUsername}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-semibold text-[#166534] shadow-sm transition hover:bg-[#FFFBEB] hover:text-[#D97706]"
                  >
                    {copiedUsername ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#65A30D]" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Username</span>
                      </>
                    )}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleContinueToLogin}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#16A34A] py-2.5 text-xs font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#65A30D]"
                >
                  <span>Continue to Login</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : mode === "login" ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                    Username or Email
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
                    <input
                      type="text"
                      required
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="ali_plutex42 or you@company.com"
                      className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] py-2.5 pl-9 pr-3 text-xs text-[#0F172A] placeholder-[#475569]/60 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#0F172A]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
                    <input
                      type={showLoginPw ? "text" : "password"}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] py-2.5 pl-9 pr-9 text-xs text-[#0F172A] placeholder-[#475569]/60 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowLoginPw((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A]"
                    >
                      {showLoginPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <p className="text-center text-[11px] text-[#475569]">
                  Sign in with your generated user credentials or your <code className="rounded bg-[#F0FDF4] px-1 text-[#166534]">.env</code> Admin credentials.
                </p>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#16A34A] py-2.5 text-xs font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#65A30D] disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Log In</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignup} className="space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Ali Khan"
                      className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] py-2 pl-9 pr-3 text-xs text-[#0F172A] placeholder-[#475569]/60 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Company Name
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder="Plutex Studio"
                      className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] py-2 pl-9 pr-3 text-xs text-[#0F172A] placeholder-[#475569]/60 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="ali@plutex.io"
                      className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] py-2 pl-9 pr-3 text-xs text-[#0F172A] placeholder-[#475569]/60 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0F172A]">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#475569]" />
                    <input
                      type={showSignupPw ? "text" : "password"}
                      required
                      minLength={8}
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="8+ chars, with letter & number"
                      className="w-full rounded-xl border border-[#E2ECE2] bg-[#F8FAF7] py-2 pl-9 pr-9 text-xs text-[#0F172A] placeholder-[#475569]/60 focus:border-[#16A34A] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#16A34A]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSignupPw((v) => !v)}
                      aria-label="Toggle password visibility"
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#475569] hover:text-[#0F172A]"
                    >
                      {showSignupPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#16A34A] py-2.5 text-xs font-semibold text-[#0F172A] shadow-sm transition hover:bg-[#65A30D] disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Create Account</span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
