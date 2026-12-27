# Concept Studio Errors & Trace Lookup

## Error Classification (`src/lib/studio/studio-client.ts`)

Concept Studio never blames the user's internet connection unless the `fetch` call actually threw a network error **and** either `navigator.onLine === false` or `GET /api/studio/health` fails.

| Error Kind | Trigger | User-Facing Message | Action |
| --- | --- | --- | --- |
| `auth_expired` | HTTP 401 (after one automatic ID token refresh retry) | `"Your session expired. Please sign in again to continue."` | **Sign in** link; typed idea kept in `localStorage` |
| `rate_limited` | HTTP 403 / 429 (after silent retries for 429) | Plain reason from server or `"Studio is busy or you've reached the temporary limit."` | **Retry** button |
| `server_error` | HTTP 5xx, non-JSON/HTML response, or network error while `/api/studio/health` is up | `"Something went wrong on our side."` + `Ref: REF-...` | **Retry** button |
| `timeout` | Client request timeout after automatic retries | `"The request timed out before finishing. Your idea is saved — please retry."` | **Retry** button |
| `network_offline` | `fetch` network error **and** offline / `/api/studio/health` failed | `"Could not reach the Studio service. Check your connection and retry."` | **Retry** button |

## Auto-Retry Policy
- **HTTP 401**: Refreshes the Firebase ID token once (`getIdToken(true)`) and retries once.
- **HTTP 429 / 502 / 503 / 504**, network errors, and timeouts: Silently retries up to **3 total attempts** with exponential backoff before surfacing an error.
- User's typed idea is persisted in `localStorage` under `iyou_studio_draft_idea`.

## Health Check
`GET /api/studio/health` (no auth, no secrets):
```json
{
  "ok": true,
  "service": "concept-studio",
  "firebaseConfigured": true,
  "modelConfigured": false,
  "plannerModel": "gemini-2.5-flash",
  "timestamp": "..."
}
```

## Looking Up a Reference ID (`REF-XXXX`)
- **Admin UI**: `/admin/studio/traces?ref=REF-XXXX` (requires admin login)
- **Admin API**: `GET /api/admin/studio/traces?ref=REF-XXXX` (requires admin login)
- **CLI script**:
  ```powershell
  npm run trace -- REF-XXXX
  ```
