import { useTranslation } from "react-i18next";
import { useApp } from "../context/AppContext";

const languages = [
  { code: "en-GB", label: "English (UK)", flag: "🇬🇧" },
  { code: "en-US", label: "English (US)", flag: "🇺🇸" },
];

export function LanguageSelector() {
  const { i18n, t } = useTranslation();
  const { state, setLocale } = useApp();

  const handleLanguageChange = (code: string) => {
    setLocale(code);
    i18n.changeLanguage(code);
  };

  return (
    <div className="language-selector" style={{ paddingInline: "0.25rem" }}>
      <label htmlFor="lang-select" className="sr-only">
        {t("profile.localeLabel")}
      </label>
      <select
        id="lang-select"
        className="select select-ghost"
        style={{ width: "100%", paddingBlock: "0.25rem" }}
        value={state.locale}
        onChange={(e) => handleLanguageChange(e.target.value)}
      >
        {languages.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.flag} {lang.label}
          </option>
        ))}
      </select>
    </div>
  );
}
