import { useApp } from "../context/AppContext";

const languages = [
  { code: "en-GB", label: "English (UK)", flag: "\u{1F1EC}\u{1F1E7}" },
  { code: "en-US", label: "English (US)", flag: "\u{1F1FA}\u{1F1F8}" },
];

export function LanguageSelector() {
  const { state, setLocale } = useApp();

  return (
    <div className="language-selector">
      <label htmlFor="lang-select" className="settings-label">
        Language
      </label>
      <select
        id="lang-select"
        className="settings-select"
        value={state.locale}
        onChange={(e) => setLocale(e.target.value)}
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
