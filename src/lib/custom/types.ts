export type CustomRequestType =
  | "3d-print"
  | "custom-design"
  | "custom-build"
  | "custom-pcb";

export type CustomRequestStatus =
  | "submitted"
  | "needs_review"
  | "in_review"
  | "needs_info"
  | "quoted"
  | "accepted"
  | "in_progress"
  | "shipped"
  | "completed"
  | "declined"
  | "cancelled";

export interface CustomFileRecord {
  fileId: string;
  name: string;
  extension: string;
  sizeBytes: number;
  storagePath: string;
  stlMetrics?: {
    volumeCm3: number;
    dimensionsMm: { x: number; y: number; z: number };
    triangleCount: number;
  } | null;
}

export interface CustomQuote {
  subtotalInr: number; // integer rupees
  gstRate: number; // e.g. 18
  gstInr: number; // integer rupees
  totalInr: number; // integer rupees
  validUntil: string; // ISO date
  notes?: string;
  quotedAt: string;
  quotedBy: string;
}

export interface CustomRateCard {
  perCm3Inr?: number;
  perGramInr?: number;
  perHourInr?: number;
  minimumChargeInr: number;
  leadTimeNote?: string;
}

export interface CustomOptionItem {
  id: string;
  type: CustomRequestType | "all";
  materials: string[];
  colours: string[];
  finishes: string[];
}

export interface CustomRequest {
  id: string;
  userId: string;
  userEmail: string | null;
  type: CustomRequestType;
  title: string;
  description: string;
  quantity: number;
  neededBy?: string | null;
  budgetInr?: number | null;
  contactPreference: "email" | "phone" | "in_app";
  contactValue?: string | null;
  materialChoice?: string | null;
  colourChoice?: string | null;
  finishChoice?: string | null;
  files: CustomFileRecord[];
  estimatedPriceInr?: number | null;
  status: CustomRequestStatus;
  prohibitedFlagReason?: string | null;
  rightsAccepted: boolean;
  rightsAcceptedAt: string;
  quote?: CustomQuote | null;
  acceptedAt?: string | null;
  acceptedBy?: string | null;
  declineReason?: string | null;
  internalNotes?: string | null;
  createdAt: string;
  updatedAt: string;
}
