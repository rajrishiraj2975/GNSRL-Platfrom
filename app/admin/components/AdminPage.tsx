"use client";

import { useEffect, useState } from "react";
import {
  getAdminLoginSettings,
  getAdminResource,
  getAdminSetupDetails,
  loginAdmin,
  logoutAdmin,
  requestPasswordReset,
  submitAdminSetupPassword,
  submitPasswordReset,
} from "../api";
import type { AdminPhase, AdminUiSettings } from "../types";
import { AdminAuthForm } from "./AdminAuthForm";
import { AdminDashboard } from "./AdminDashboard";

const tokenKey = "gnsrl-admin-token";

export const AdminPage = () => {
  const [phase, setPhase] = useState<AdminPhase>("loading");
  const [token, setToken] = useState("");
  const [loginSettings, setLoginSettings] = useState<AdminUiSettings>({ password_reveal_seconds: 2, density: "compact", notifications_enabled: true });
  const [resetToken] = useState(() => typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("reset_token") || "");
  const [setupToken] = useState(() => typeof window === "undefined" ? "" : new URLSearchParams(window.location.search).get("setup_token") || "");

  useEffect(() => {
    void getAdminLoginSettings().then(setLoginSettings).catch(() => undefined);
    const restoreSession = async () => {
      const savedToken = localStorage.getItem(tokenKey) ?? "";
      if (!savedToken) {
        setPhase("login");
        return;
      }
      try {
        await getAdminResource("/admin/me", savedToken);
        setToken(savedToken);
        setPhase("dashboard");
      } catch {
        localStorage.removeItem(tokenKey);
        setPhase("login");
      }
    };
    void restoreSession();
  }, []);

  const saveToken = (newToken: string) => {
    localStorage.setItem(tokenKey, newToken);
    setToken(newToken);
    setPhase("dashboard");
  };

  const handleLogin = async (username: string, password: string, terminateExisting = false) => {
    const response = await loginAdmin(username, password, terminateExisting);
    saveToken(response.token);
  };

  const handleLogout = () => {
    if (token) void logoutAdmin(token).catch(() => undefined);
    localStorage.removeItem(tokenKey);
    setToken("");
    setPhase("login");
  };

  if (phase === "loading") {
    return <main className="adminLoading">Loading administration…</main>;
  }
  if (phase === "login") {
    return <AdminAuthForm initialResetToken={resetToken} initialSetupToken={setupToken} onForgotPassword={requestPasswordReset} onLoadSetup={getAdminSetupDetails} onResetPassword={submitPasswordReset} onSetupPassword={submitAdminSetupPassword} onSubmit={handleLogin} passwordRevealSeconds={loginSettings.password_reveal_seconds} />;
  }
  return <AdminDashboard token={token} onLogout={handleLogout} />;
};
