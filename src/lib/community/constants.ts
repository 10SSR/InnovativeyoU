export const INTEREST_TAGS = [
  "Arduino",
  "ESP32",
  "Raspberry Pi",
  "Robotics",
  "IoT",
  "3D Printing",
  "PCB Design",
  "Power Electronics",
  "Drones",
  "Sensors",
  "Wearables",
  "Audio",
  "Home Automation",
  "Solar & Energy",
  "Machine Learning",
  "ROS",
] as const;

export const REPORT_REASONS = [
  { id: "spam", label: "Spam or self-promotion" },
  { id: "harassment", label: "Harassment or bullying" },
  { id: "unsafe_electronics", label: "Unsafe electrical/battery advice" },
  { id: "nsfw", label: "Inappropriate or explicit content" },
  { id: "scam", label: "Scam, fraud, or counterfeit" },
  { id: "hate", label: "Hate speech or discrimination" },
  { id: "privacy", label: "Shares personal info (phone, email, address)" },
  { id: "other", label: "Something else" },
] as const;

export type ReportReasonId = (typeof REPORT_REASONS)[number]["id"];

export const RESERVED_USERNAMES = new Set([
  "admin",
  "administrator",
  "innovativeyou",
  "innovators",
  "iu",
  "support",
  "help",
  "mod",
  "moderator",
  "system",
  "official",
  "community",
  "explore",
  "search",
  "qa",
  "q-and-a",
  "groups",
  "challenges",
  "demos",
  "messages",
  "notifications",
  "create",
  "settings",
  "onboarding",
  "profile",
  "post",
  "p",
  "api",
  "shop",
  "cart",
  "checkout",
  "workspace",
  "ai",
  "null",
  "undefined",
  "root",
]);

export const MAX_POST_IMAGES = 10;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_VIDEO_SECONDS = 60;
export const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
export const ALLOWED_VIDEO_TYPES = new Set(["video/mp4", "video/webm"]);

export function isDemoDataEnabled(): boolean {
  return (
    process.env.NODE_ENV !== "production" &&
    process.env.NEXT_PUBLIC_DEMO_DATA === "true"
  );
}
