import { useState, type FormEvent } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp } from "../context/AppContext";
import { type AuthUser } from "../store/auth";

interface LoginResponse {
  mfa_required: boolean;
  mfa_token?: string;
  mfa_method?: string;
  user?: AuthUser;
  access_token?: string;
  refresh_token?: string;
  expires_at?: string;
}

interface LoginPageProps {
  onNavigateRegister: () => void;
}

export function LoginPage({ onNavigateRegister }: LoginPageProps) {
  const { login } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaToken, setMfaToken] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await api.post<ApiResponse<LoginResponse>>("/api/v1/auth/login", { email, password });
      const data = res.data;

      if (data.mfa_required && data.mfa_token) {
        setMfaToken(data.mfa_token);
        setMfaRequired(true);
        setLoading(false);
        return;
      }

      if (data.user && data.access_token && data.refresh_token) {
        login({ user: data.user, accessToken: data.access_token, refreshToken: data.refresh_token });
      }
    } catch (e: unknown) {
      const errObj = e as { error?: { message?: string } };
      setError(errObj?.error?.message ?? "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleMfaSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await api.post<ApiResponse<LoginResponse>>("/api/v1/auth/mfa/verify", {
        mfa_token: mfaToken,
        code: mfaCode,
      });
      const data = res.data;

      if (data.user && data.access_token && data.refresh_token) {
        login({ user: data.user, accessToken: data.access_token, refreshToken: data.refresh_token });
      }
    } catch (e: unknown) {
      const errObj = e as { error?: { message?: string } };
      setError(errObj?.error?.message ?? "Invalid code. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  if (mfaRequired) {
    return (
      <main className="auth-page">
        <div className="auth-card" role="main">
          <h1 className="auth-title">Two-Factor Authentication</h1>
          <form onSubmit={(e) => void handleMfaSubmit(e)} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="mfa-code">
                Enter your authentication code
              </label>
              <input
                id="mfa-code"
                className="form-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={mfaCode}
                onChange={(e) => setMfaCode(e.target.value)}
                required
                autoFocus
              />
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={loading}>
              {loading ? "Verifying…" : "Verify"}
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-card" role="main">
        <h1 className="auth-title">Sign in to Constellia</h1>
        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">Email</label>
            <input
              id="login-email"
              className="form-input"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="login-password">Password</label>
            <input
              id="login-password"
              className="form-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p style={{ marginBlockStart: "1.25rem", textAlign: "center", fontSize: "0.9rem", color: "var(--color-text-secondary)" }}>
          Don&apos;t have an account?{" "}
          <button className="btn btn-ghost" style={{ display: "inline", padding: "0", fontWeight: "600", color: "var(--color-accent)" }} onClick={onNavigateRegister}>
            Register
          </button>
        </p>
      </div>
    </main>
  );
}
