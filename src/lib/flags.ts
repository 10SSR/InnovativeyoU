export const FEATURES = {
  demoVideo: Boolean(process.env.NEXT_PUBLIC_DEMO_VIDEO_URL),
  workspace: true,
  wishlist: true,
  refurbished: false,
  trending: false,
  recommendations: false,
  print3d: true,
  customPcb: false,
  customProjects: true,
  packaging: false,
  community: false,
  marketplace: false,
  myStory: false,
  progress: false,
  autocad: process.env.FEATURE_AUTOCAD_ENABLED === "true",
} as const;

export type FeatureKey = keyof typeof FEATURES;
