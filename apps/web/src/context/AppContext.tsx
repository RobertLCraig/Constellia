/**
 * Global application context.
 *
 * Provides: auth state, active community/channel, and dispatch.
 */

import { createContext, useContext, useReducer, useEffect, type ReactNode } from "react";
import { type AuthState, type AuthUser, loadAuthState, applyAuthState, clearAuthState } from "../store/auth";
import { setAccessToken } from "../lib/api";
import { connectWs } from "../lib/ws";
import { themes, type ThemeId } from "@constellia/theme";
import { fonts, type FontId, fontSizeScales, type FontSizeId } from "@constellia/theme";

// ── State ────────────────────────────────────────────────────────────────────

export interface AppState {
  auth: AuthState;
  activeCommunityId: string | null;
  activeChannelId: string | null;
  activeChannelName: string | null;
  activeChannelType: string | null;
  activeChannelDescription: string | null;
  locale: string;
  dmView: boolean;
  theme: ThemeId;
  font: FontId;
  fontSize: FontSizeId;
}

// ── Actions ──────────────────────────────────────────────────────────────────

type Action =
  | { type: "LOGIN"; auth: AuthState }
  | { type: "LOGOUT" }
  | { type: "SET_COMMUNITY"; id: string }
  | { type: "SET_CHANNEL"; id: string | null; name?: string; channelType?: string; description?: string | null }
  | { type: "SET_LOCALE"; locale: string }
  | { type: "SET_DM_VIEW"; dmView: boolean }
  | { type: "SET_THEME"; theme: ThemeId }
  | { type: "SET_FONT"; font: FontId }
  | { type: "SET_FONT_SIZE"; fontSize: FontSizeId };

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
        activeChannelDescription: null,
      };
    case "SET_COMMUNITY":
      return {
        ...state,
        activeCommunityId: action.id,
        activeChannelId: null,
        activeChannelName: null,
        activeChannelType: null,
        activeChannelDescription: null,
      };
    case "SET_CHANNEL":
      return {
        ...state,
        activeChannelId: action.id,
        activeChannelName: action.name ?? null,
        activeChannelType: action.channelType ?? "text",
        activeChannelDescription: action.description ?? null,
      };
    case "SET_LOCALE":
      return { ...state, locale: action.locale };
    case "SET_DM_VIEW":
      return { ...state, dmView: action.dmView };
    case "SET_THEME":
      return { ...state, theme: action.theme };
    case "SET_FONT":
      return { ...state, font: action.font };
    case "SET_FONT_SIZE":
      return { ...state, fontSize: action.fontSize };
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
  setActiveChannel: (id: string | null, name?: string, channelType?: string, description?: string | null) => void;
  setLocale: (locale: string) => void;
  setDmView: (dmView: boolean) => void;
  setTheme: (theme: ThemeId) => void;
  setFont: (font: FontId) => void;
  setFontSize: (fontSize: FontSizeId) => void;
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
    activeChannelDescription: null,
    locale: localStorage.getItem("constellia_locale") ?? "en-GB",
    dmView: false,
    theme: (localStorage.getItem("constellia_theme") as ThemeId) ?? "dark",
    font: (localStorage.getItem("constellia_font") as FontId) ?? "system",
    fontSize: (localStorage.getItem("constellia_font_size") as FontSizeId) ?? "medium",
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
  const setActiveChannel = (id: string | null, name?: string, channelType?: string, description?: string | null) =>
    dispatch({ type: "SET_CHANNEL", id, name, channelType, description });
  const RTL_LOCALES = new Set(["ar", "he", "fa", "ur", "ps"]);

  const setLocale = (locale: string) => {
    localStorage.setItem("constellia_locale", locale);
    dispatch({ type: "SET_LOCALE", locale });
    const lang = locale.split("-")[0] ?? locale;
    document.documentElement.lang = locale;
    document.documentElement.dir = RTL_LOCALES.has(lang) ? "rtl" : "ltr";
  };

  const setTheme = (theme: ThemeId) => {
    localStorage.setItem("constellia_theme", theme);
    dispatch({ type: "SET_THEME", theme });
  };

  const setFont = (font: FontId) => {
    localStorage.setItem("constellia_font", font);
    dispatch({ type: "SET_FONT", font });
  };

  const setFontSize = (fontSize: FontSizeId) => {
    localStorage.setItem("constellia_font_size", fontSize);
    dispatch({ type: "SET_FONT_SIZE", fontSize });
  };

  // Apply direction on initial load
  useEffect(() => {
    const lang = state.locale.split("-")[0] ?? state.locale;
    document.documentElement.lang = state.locale;
    document.documentElement.dir = RTL_LOCALES.has(lang) ? "rtl" : "ltr";
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Apply theme, font, and font size to :root CSS variables
  useEffect(() => {
    const root = document.documentElement;
    const themeDef = themes[state.theme];
    if (themeDef) {
      for (const [prop, value] of Object.entries(themeDef.variables)) {
        root.style.setProperty(prop, value);
      }
    }
    // Override font family if not using theme default
    const fontDef = fonts[state.font];
    if (fontDef) {
      root.style.setProperty("--font-family", fontDef.cssValue);
    }
    // Apply font size scale
    const scale = fontSizeScales[state.fontSize];
    if (scale) {
      root.style.fontSize = `calc(16px * ${scale})`;
    }
  }, [state.theme, state.font, state.fontSize]);

  return (
    <AppContext.Provider value={{ state, login, logout, setActiveCommunity, setActiveChannel, setLocale, setDmView, setTheme, setFont, setFontSize }}>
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
