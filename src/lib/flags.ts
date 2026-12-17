export const FEATURES = {
  demoVideo: Boolean(process.env.NEXT_PUBLIC_DEMO_VIDEO_URL),
  workspace: true,
  wishlist: true,
  refurbished: false,
  trending: false,
  recommendations: false,
  print3d: false,
  customPcb: false,
  packaging: false,
  community: false,
  marketplace: false,
  myStory: false,
  progress: false,
} as const;

export type FeatureKey = keyof typeof FEATURES;
