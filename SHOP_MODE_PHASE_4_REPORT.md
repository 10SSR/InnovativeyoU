# Shop Mode — Phase 4 Report

## Completed
- `src/stores/parts-list-store.ts`: Zustand store persisted in `localStorage` (`iyu-parts-list-v1`) with `addItem`, `addItems`, `removeItem`, `updateQuantity`, `updateNotes`, `updateUserPrice`, `mergeItems`, `getUserEnteredTotal`, plus `buildPartsListCsv`, `buildPartsListText`, `encodeSharePayload`, `decodeSharePayload`.
- `src/app/api/parts-list/route.ts`: Authenticated `GET`/`PUT` endpoint storing personal parts list items in Firestore `users/{uid}/partsList/{itemId}`.
- `src/app/(shop)/parts-list/page.tsx` & `src/components/shop/parts-list-client.tsx`:
  - Shows photo, name, category, **spec to look for** (no competitor store links), quantity, notes, and user-entered **My price (optional)** field computing a personal total strictly from numbers the user typed.
  - Buttons: **Copy list**, **Download CSV**, **Print / Save PDF**, **Share link** (read-only `?shared=...`), and **Notify me for these parts**.
  - Guest banner prompting sign-in to sync; auto-merges localStorage list with Firestore on sign-in.
- Integrations updated to use "Add to my parts list" and hide prices/stock when coming soon:
  - `src/components/community/parts-used-panel.tsx`
  - `src/components/studio/parts-table.tsx`
  - `src/components/workspace/project-workspace-client.tsx`
