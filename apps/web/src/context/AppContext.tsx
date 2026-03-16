/**
 * Global application context.
 *
 * Provides: auth state, active community/channel, and dispatch.
 */

import { createContext, useContext, useReducer, useEffect, type ReactNode } from "react";
import { type AuthState, type AuthUser, loadAuthState, applyAuthState, clearAuthState } from "../store/auth";
import { setAccessToken } from "../lib/api";
import { connectWs } from "../lib/ws";

// ── State ────────────────────────────────────────────────────────────────────

export interface AppState {
  auth: AuthState;
  activeCommunityId: string | null;
  activeChannelId: string | null;
  activeChannelName: string | null;
  activeChannelType: string | null;
  locale: string;
  dmView: boolean;
}

// ── Actions ──────────────────────────────────────────────────────────────────

type Action =
  | { type: "LOGIN"; auth: AuthState }
  | { type: "LOGOUT" }
  | { type: "SET_COMMUNITY"; id: string }
  | { type: "SET_CHANNEL"; id: string | null; name?: string; channelType?: string }
  | { type: "SET_LOCALE"; locale: string }
  | { type: "SET_DM_VIEW"; dmView: boolean };

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "LOGIN":
      return { ...state, auth: action.auth };
    case "LOGOUT":
      return {
        ...state,
        auth: { user: null, accessToken: null, refreshToken: null },
        activeCommunityId: null,
        activeChannelId: null,
        activeChannelName: null,
        activeChannelType: null,
      };
    case "SET_COMMUNITY":
      return {
        ...state,
        activeCommunityId: action.id,
        activeChannelId: null,
        activeChannelName: null,
        activeChannelType: null,
      };
    case "SET_CHANNEL":
      return {
        ...state,
        activeChannelId: action.id,
        activeChannelName: action.name ?? null,
        activeChannelType: action.channelType ?? "text",
      };
    case "SET_LOCALE":
      return { ...state, locale: action.locale };
    case "SET_DM_VIEW":
      return { ...state, dmView: action.dmView };
    default:
      return state;
  }
}

// ── Context ──────────────────────────────────────────────────────────────────

interface AppContextValue {
  state: AppState;
  login: (auth: AuthState) => void;
  logout: () => void;
  setActiveCommunity: (id: string) => void;
  setActiveChannel: (id: string | null, name?: string, channelType?: string) => void;
  setLocale: (locale: string) => void;
  setDmView: (dmView: boolean) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const savedAuth = loadAuthState();

  const [state, dispatch] = useReducer(reducer, {
    auth: savedAuth,
    activeCommunityId: null,
    activeChannelId: null,
    activeChannelName: null,
    activeChannelType: null,
    locale: localStorage.getItem("constellia_locale") ?? "en-GB",
    dmView: false,
  });

  // Restore WS connection on page load if already logged in
  useEffect(() => {
    if (savedAuth.accessToken) {
      setAccessToken(savedAuth.accessToken);
      connectWs(savedAuth.accessToken);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const login = (auth: AuthState) => {
    applyAuthState(auth);
    dispatch({ type: "LOGIN", auth });
  };

  const logout = () => {
    clearAuthState();
    dispatch({ type: "LOGOUT" });
  };

  const setActiveCommunity = (id: string) => {
    dispatch({ type: "SET_DM_VIEW", dmView: false });
    dispatch({ type: "SET_COMMUNITY", id });
  };
  const setDmView = (dmView: boolean) => dispatch({ type: "SET_DM_VIEW", dmView });
  const setActiveChannel = (id: string | null, name?: string, channelType?: string) =>
    dispatch({ type: "SET_CHANNEL", id, name, channelType });
  const RTL_LOCALES = new Set(["ar", "he", "fa", "ur", "ps"]);

  const setLocale = (locale: string) => {
    localStorage.setItem("constellia_locale", locale);
    dispatch({ type: "SET_LOCALE", locale });
    // Update html[dir] and html[lang] for RTL/LTR layout
    const lang = locale.split("-")[0] ?? locale;
    document.documentElement.lang = locale;
    document.documentElement.dir = RTL_LOCALES.has(lang) ? "rtl" : "ltr";
  };

  // Apply direction on initial load
  useEffect(() => {
    const lang = state.locale.split("-")[0] ?? state.locale;
    document.documentElement.lang = state.locale;
    document.documentElement.dir = RTL_LOCALES.has(lang) ? "rtl" : "ltr";
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <AppContext.Provider value={{ state, login, logout, setActiveCommunity, setActiveChannel, setLocale, setDmView }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}

export function useAuth(): AuthState {
  return useApp().state.auth;
}

export function useCurrentUser(): AuthUser | null {
  return useAuth().user;
}
