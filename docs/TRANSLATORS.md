# TRANSLATORS.md — Guide for Community Translators

---

## Thank You

Constellia is built for communities worldwide. Community translations
make it accessible to non-English speakers. Thank you for contributing.

---

## Translation Files

All translation files are located in:
```
packages/i18n/locales/
```

The primary/fallback locale is `en-GB.json`. This is the source of truth.
All other locales are translations of `en-GB.json`.

---

## File Format

Translation files are JSON using **ICU Message Format** for interpolation,
pluralisation, and gender-aware strings.

### Simple string
```json
{
  "auth": {
    "login": {
      "title": "Sign in to Constellia"
    }
  }
}
```

### String with interpolation
```json
{
  "chat": {
    "typing": {
      "one": "{name} is typing…",
      "other": "{name} and {count} others are typing…"
    }
  }
}
```

### Plural forms
```json
{
  "community": {
    "members": "{count, plural, one {# member} other {# members}}"
  }
}
```

---

## Namespace Structure

| Namespace | Contents |
|---|---|
| `common` | Shared UI labels (Save, Cancel, Delete, Loading…) |
| `auth` | Login, register, password reset |
| `community` | Community creation, settings, members |
| `channel` | Channel management |
| `chat` | Messages, typing indicators, presence |
| `profile` | User settings, avatar, display name |
| `settings` | App preferences, theme, font, accessibility |
| `errors` | Error messages (keyed by error code) |
| `notifications` | Notification text |
| `a11y` | Screen reader announcements, aria labels |

---

## How to Contribute

### Adding a new locale

1. Copy `packages/i18n/locales/en-GB.json` to your locale file:
   `packages/i18n/locales/fr-FR.json`

2. Translate all values. Do NOT translate the keys — only the values.

3. Preserve all ICU placeholders exactly:
   `{name}`, `{count}`, `{date}`, etc.

4. Submit a pull request with the new locale file.

### Updating an existing translation

1. Find the key in `en-GB.json` that needs updating
2. Update the corresponding value in your locale file
3. Submit a pull request

---

## Variables and Placeholders

Never translate text inside `{ }` curly braces — these are runtime values.

```
✅ Correct:   "Bonjour, {name} !"
❌ Incorrect: "Bonjour, {nom} !"
```

---

## Locale File Checklist

Before submitting, verify:
- [ ] All keys from `en-GB.json` are present
- [ ] No ICU placeholders are missing or renamed
- [ ] `APP_COMMUNITY_LABEL` key is translated appropriately
- [ ] Plural forms use the correct ICU plural categories for your language
- [ ] BCP 47 locale code is correct (e.g. `fr-FR`, not `fr_FR`)

---

## BCP 47 Locale Codes

Use the format `language-REGION`:
- English (UK): `en-GB`
- English (US): `en-US`
- French (France): `fr-FR`
- German (Germany): `de-DE`
- Spanish (Spain): `es-ES`
- Japanese: `ja-JP`
- Arabic (Saudi Arabia): `ar-SA`

---

## RTL Languages

For right-to-left languages (Arabic, Hebrew, Persian, Urdu):
- Constellia uses CSS logical properties throughout
- RTL layout is supported from Phase 1
- Please note in your PR that the locale is RTL

---

## Questions?

Open a GitHub issue with the `i18n` label, or reach out in the
community.

---

_Last updated: 2026-03-16_
