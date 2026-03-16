import { useState, useEffect, type FormEvent } from "react";
import { api, type ApiResponse } from "../lib/api";
import { useApp } from "../context/AppContext";
import { type AuthUser } from "../store/auth";

interface RegisterResponse {
  user: AuthUser;
  access_token: string;
  refresh_token: string;
}

interface RegisterPageProps {
  onNavigateLogin: () => void;
}

const OAUTH_LABELS: Record<string, { label: string; icon: string }> = {
  google:    { label: "Google",    icon: "G" },
  microsoft: { label: "Microsoft", icon: "M" },
  apple:     { label: "Apple",     icon: "" },
  linkedin:  { label: "LinkedIn",  icon: "in" },
};

export function RegisterPage({ onNavigateLogin }: RegisterPageProps) {
  const { login } = useApp();
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<string | null>(null);
  const [enabledProviders, setEnabledProviders] = useState<string[]>([]);

  useEffect(() => {
    api
      .get<ApiResponse<{ providers: string[] }>>("/api/v1/auth/oauth/providers")
      .then((res) => setEnabledProviders(res.data.providers))
      .catch(() => { });
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!consent) {
      setError("You must accept the privacy policy to register.");
      return;
    }
    setLoading(true);

    try {
      const res = await api.post<ApiResponse<RegisterResponse>>("/api/v1/auth/register", {
        email,
        username,
        password,
        consent,
      });
      const data = res.data;
      login({ user: data.user, accessToken: data.access_token, refreshToken: data.refresh_token });
    } catch (e: unknown) {
      const errObj = e as { error?: { message?: string } };
      setError(errObj?.error?.message ?? "Registration failed. Please try again.");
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
      setError(`Failed to initiate ${provider} sign-up.`);
      setOauthLoading(null);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-card" role="main">
        <h1 className="auth-title">Create an account</h1>

        {enabledProviders.length > 0 && (
          <>
            <div
              className="oauth-buttons"
              role="group"
              aria-label="Register with a social account"
            >
              {enabledProviders.map((provider) => {
                const meta = OAUTH_LABELS[provider] ?? { label: provider, icon: "?" };
                return (
                  <button
                    key={provider}
                    className="btn btn-oauth"
                    onClick={() => void handleOAuth(provider)}
                    disabled={!!oauthLoading || loading}
                    aria-label={`Continue with ${meta.label}`}
                  >
                    <span className="oauth-icon" aria-hidden="true">{meta.icon}</span>
                    {oauthLoading === provider ? "Redirecting…" : meta.label}
                  </button>
                );
              })}
            </div>
            <div className="auth-divider" role="separator" aria-label="or register with email">
              <span>or</span>
            </div>
          </>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          <div className="form-group">
            <label className="form-label" htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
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
            <label className="form-label" htmlFor="reg-username">Username</label>
            <input
              id="reg-username"
              className="form-input"
              type="text"
              autoComplete="username"
              minLength={2}
              maxLength={32}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label className="form-label" htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              className="form-input"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <div className="form-group" style={{ flexDirection: "row", alignItems: "center", gap: "0.625rem" }}>
            <input
              id="reg-consent"
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              required
              style={{ width: "1rem", height: "1rem", cursor: "pointer" }}
            />
            <label htmlFor="reg-consent" style={{ fontSize: "0.875rem", cursor: "pointer" }}>
              I agree to the{" "}
              <a
                href={import.meta.env["VITE_PRIVACY_POLICY_URL"] as string ?? "#"}
                target="_blank"
                rel="noreferrer"
                style={{ color: "var(--color-accent)" }}
              >
                Privacy Policy
              </a>
            </label>
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={loading || !!oauthLoading}>
            {loading ? "Creating account…" : "Register"}
          </button>
        </form>

        <p style={{ marginBlockStart: "1.25rem", textAlign: "center", fontSize: "0.9rem", color: "var(--color-text-secondary)" }}>
          Already have an account?{" "}
          <button
            className="btn btn-ghost"
            style={{ display: "inline", padding: "0", fontWeight: "600", color: "var(--color-accent)" }}
            onClick={onNavigateLogin}
          >
            Sign in
          </button>
        </p>
      </div>
    </main>
  );
}
