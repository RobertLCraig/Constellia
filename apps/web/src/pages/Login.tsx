import { useState, useEffect, type FormEvent } from "react";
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

interface OAuthExchangeResponse {
  user: AuthUser;
  access_token: string;
  refresh_token: string;
  expires_at: string;
}

interface LoginPageProps {
  onNavigateRegister: () => void;
}

const OAUTH_LABELS: Record<string, { label: string; icon: string }> = {
  google:    { label: "Google",    icon: "G" },
  microsoft: { label: "Microsoft", icon: "M" },
  apple:     { label: "Apple",     icon: "" },
  linkedin:  { label: "LinkedIn",  icon: "in" },
};

export function LoginPage({ onNavigateRegister }: LoginPageProps) {
  const { login } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaRequired, setMfaRequired] = useState(false);
  const [mfaToken, setMfaToken] = useState("");
  const [mfaCode, setMfaCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);
  const [enabledProviders, setEnabledProviders] = useState<string[]>([]);

  // Handle OAuth callback (?oauth_code=... or ?oauth_error=...) on mount
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const oauthCode = params.get("oauth_code");
    const oauthError = params.get("oauth_error");

    if (oauthError) {
      setError(`OAuth sign-in failed: ${oauthError.replace(/_/g, " ")}`);
      window.history.replaceState({}, "", window.location.pathname);
      return;
    }

    if (oauthCode) {
      window.history.replaceState({}, "", window.location.pathname);
      setLoading(true);
      api
        .post<ApiResponse<OAuthExchangeResponse>>("/api/v1/auth/oauth/exchange", {
          code: oauthCode,
        })
        .then((res) => {
          login({
            user: res.data.user,
            accessToken: res.data.access_token,
            refreshToken: res.data.refresh_token,
          });
        })
        .catch(() => setError("OAuth sign-in failed. Please try again."))
        .finally(() => setLoading(false));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch which OAuth providers are enabled on this server
  useEffect(() => {
    api
      .get<ApiResponse<{ providers: string[] }>>("/api/v1/auth/oauth/providers")
      .then((res) => setEnabledProviders(res.data.providers))
      .catch(() => { });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const res = await api.post<ApiResponse<LoginResponse>>("/api/v1/auth/login", {
        email,
        password,
      });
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

  const handleOAuth = async (provider: string) => {
    setOauthLoading(provider);
    try {
      const res = await api.get<ApiResponse<{ auth_url: string }>>(
        `/api/v1/auth/oauth/${provider}`,
      );
      window.location.href = res.data.auth_url;
    } catch {
      setError(`Failed to initiate ${provider} sign-in.`);
      setOauthLoading(null);
    }
  };

  if (mfaRequired) {
    return (
      <main className="auth-page">
        <div className="auth-card" role="main">
          <h1 className="auth-title">Two-Factor Authentication</h1>
          <form onSubmit={(e) => void handleMfaSubmit(e)} noValidate>
            <div className="form-group">
              <label className="form-label" htmlFor="mfa-code">Authentication code</label>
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

        {enabledProviders.length > 0 && (
          <>
            <div
              className="oauth-buttons"
              role="group"
              aria-label="Sign in with a social account"
            >
              {enabledProviders.map((provider) => {
                const meta = OAUTH_LABELS[provider] ?? { label: provider, icon: "?" };
                return (
                  <button
                    key={provider}
                    className="btn btn-oauth"
                    onClick={() => void handleOAuth(provider)}
                    disabled={!!oauthLoading || loading}
                    aria-label={`Sign in with ${meta.label}`}
                  >
                    <span className="oauth-icon" aria-hidden="true">{meta.icon}</span>
                    {oauthLoading === provider ? "Redirecting…" : meta.label}
                  </button>
                );
              })}
            </div>
            <div className="auth-divider" role="separator" aria-label="or sign in with email">
              <span>or</span>
            </div>
          </>
        )}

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
              autoFocus={enabledProviders.length === 0}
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
          <button
            type="submit"
            className="btn btn-primary"
            disabled={loading || !!oauthLoading}
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p style={{ marginBlockStart: "1.25rem", textAlign: "center", fontSize: "0.9rem", color: "var(--color-text-secondary)" }}>
          Don&apos;t have an account?{" "}
          <button
            className="btn btn-ghost"
            style={{ display: "inline", padding: "0", fontWeight: "600", color: "var(--color-accent)" }}
            onClick={onNavigateRegister}
          >
            Register
          </button>
        </p>
      </div>
    </main>
  );
}
