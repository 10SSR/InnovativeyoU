export type HistoryToolId =
  | "concept-studio"
  | "ask-iu"
  | "pdf-guides"
  | "circuit-sim"
  | "pcb-studio"
  | "print-prep"
  | "blocks"
  | "dxf-export"
  | "report";

export type HistoryScope = "guest" | `user:${string}`;

export type HistorySaveStatus =
  | "idle"
  | "saving"
  | "saved"
  | "offline"
  | "full"
  | "retrying";

export interface HistoryItemMeta {
  id: string;
  tool: HistoryToolId;
  title: string;
  summary: string;
  thumbnail: string | null;
  createdAt: string;
  updatedAt: string;
  lastOpenedAt: string;
  pinned: boolean;
  deletedAt: string | null;
  schemaVersion: number;
  payloadRef: string;
  payloadSizeBytes?: number;
  pendingSync?: boolean;
  pendingDelete?: boolean;
  source?: "history" | "ai_conversations" | "guides";
  extra?: Record<string, string | number | boolean | null>;
}

export interface HistoryPayloadEnvelope {
  schemaVersion: number;
  updatedAt: string;
  data: unknown;
}

export interface HistoryAdapter<TState = unknown, TPayload = unknown> {
  tool: HistoryToolId;
  label: string;
  shortLabel: string;
  icon:
    | "box"
    | "sparkles"
    | "file-text"
    | "cpu"
    | "layers"
    | "printer"
    | "blocks"
    | "ruler"
    | "clipboard";
  route: string;
  schemaVersion: number;
  /** If true, list/payload are managed by an existing backend store (e.g. Ask IU ai_conversations). */
  externalSource?: boolean;
  getItemRoute: (item: HistoryItemMeta) => string;
  serialize: (state: TState) => TPayload;
  restore: (payload: TPayload) => TState;
  makeThumbnail?: (state: TState) => string | null;
  makeTitle: (state: TState) => string;
  makeSummary?: (state: TState) => string;
  migrate: (old: unknown, fromVersion: number) => TPayload;
}

export interface HistoryGroupBuckets {
  pinned: HistoryItemMeta[];
  today: HistoryItemMeta[];
  yesterday: HistoryItemMeta[];
  previous7Days: HistoryItemMeta[];
  older: HistoryItemMeta[];
  recentlyDeleted: HistoryItemMeta[];
}

export interface HistorySaveResult {
  ok: boolean;
  item?: HistoryItemMeta;
  reason?: "full" | "payload_too_large" | "offline" | "error";
  message?: string;
}

export const HISTORY_MAX_ITEMS_USER = 200;
export const HISTORY_MAX_ITEMS_GUEST = 10;
export const HISTORY_MAX_PAYLOAD_BYTES = 1_048_576; // 1 MB
export const HISTORY_MAX_THUMBNAIL_BYTES = 40_960; // 40 KB
export const HISTORY_RETENTION_DAYS = 30;
export const HISTORY_RETENTION_MS = HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
export const HISTORY_AUTOSAVE_DEBOUNCE_MS = 2000;

export const HISTORY_FULL_MESSAGE = "History is full — delete old items to save more";
export const HISTORY_GUEST_FULL_MESSAGE =
  "Guest history is full (10 items) — delete old items or sign in to save up to 200.";
export const HISTORY_PAYLOAD_TOO_LARGE_MESSAGE =
  "This design is too large to save in history (1 MB limit).";
export const HISTORY_GUEST_NOTICE = "Sign in to keep your designs across devices.";
