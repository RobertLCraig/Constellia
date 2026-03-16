# API-COMPATIBILITY.md — Client Version Compatibility Matrix

> Updated at the start of every phase.

---

## Current API Version: 1

---

## Compatibility Matrix

| Client Version | API v1 | Notes |
|---|---|---|
| 1.0.0 | ✅ Compatible | Initial release |

---

## Minimum Client Version Policy

`X-Min-Client-Version` is set to `1.0.0` until a breaking change is introduced.

When a breaking change is introduced:
1. Increment the major API version (v2)
2. Update `X-Min-Client-Version`
3. Add a row to the matrix above with the deprecation date for the old version
4. Provide a migration guide for client developers

---

## Deprecation Policy

- API versions are supported for a minimum of 6 months after a new version ships
- Operators will be notified via release notes
- `X-Min-Client-Version` will only be raised after the deprecation window closes

---

_Last updated: 2026-03-16_
