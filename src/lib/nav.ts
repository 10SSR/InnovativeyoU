import { FEATURES, type FeatureKey } from "./flags";

export interface NavItem {
  testId: string;
  label: string;
  href: string;
  icon: string;
  flag?: FeatureKey;
  domain?: string;
  aiAccent?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const SIDEBAR_GROUPS: NavGroup[] = [
  {
    label: "Explore",
    items: [
      { testId: "nav-home", label: "Home", href: "/", icon: "#i-home" },
      { testId: "nav-shop", label: "All Products", href: "/shop", icon: "#i-shop" },
      { testId: "nav-kits", label: "Project Kits", href: "/kits", icon: "#i-cube" },
      {
        testId: "nav-refurbished",
        label: "Refurbished",
        href: "/refurbished",
        icon: "#i-fresh",
        flag: "refurbished",
      },
      {
        testId: "nav-trending",
        label: "Trending",
        href: "/trending",
        icon: "#i-trend",
        flag: "trending",
      },
      {
        testId: "nav-recommended",
        label: "Recommended for You",
        href: "/recommended",
        icon: "#i-star",
        flag: "recommendations",
      },
    ],
  },
  {
    label: "Build with IU",
    items: [
      {
        testId: "nav-ai",
        label: "IU AI Assistant",
        href: "/ai",
        icon: "#i-spark",
        aiAccent: true,
      },
      {
        testId: "nav-workspace",
        label: "Project Workspace",
        href: "/workspace",
        icon: "#i-work",
        flag: "workspace",
      },
      {
        testId: "nav-checker",
        label: "Compatibility Checker",
        href: "/compatibility",
        icon: "#i-shield",
      },
    ],
  },
  {
    label: "Make it",
    items: [
      {
        testId: "nav-custom",
        label: "Custom Projects",
        href: "/custom",
        icon: "#i-work",
        flag: "customProjects",
      },
      {
        testId: "nav-print",
        label: "Custom 3D Prints",
        href: "/print",
        icon: "#i-print",
        flag: "print3d",
      },
      {
        testId: "nav-pcb",
        label: "Custom PCB",
        href: "/pcb",
        icon: "#i-pcb",
        flag: "customPcb",
      },
      {
        testId: "nav-packaging",
        label: "Packaging",
        href: "/packaging",
        icon: "#i-box",
        flag: "packaging",
      },
    ],
  },
  {
    label: "Sections",
    items: [
      {
        testId: "nav-sec-mechanical",
        label: "Mechanical",
        href: "/shop?domain=mechanical",
        icon: "#i-gear",
        domain: "mechanical",
      },
      {
        testId: "nav-sec-electrical",
        label: "Electrical",
        href: "/shop?domain=electrical",
        icon: "#i-bolt",
        domain: "electrical",
      },
      {
        testId: "nav-sec-electronics",
        label: "Electronics",
        href: "/shop?domain=electronics",
        icon: "#i-chip",
        domain: "electronics",
      },
      {
        testId: "nav-sec-software",
        label: "Software & IoT",
        href: "/shop?domain=software",
        icon: "#i-code",
        domain: "software",
      },
    ],
  },
  {
    label: "Community",
    items: [
      {
        testId: "nav-community",
        label: "Community",
        href: "/community",
        icon: "#i-people",
        flag: "community",
      },
      {
        testId: "nav-marketplace",
        label: "Marketplace",
        href: "/marketplace",
        icon: "#i-market",
        flag: "marketplace",
      },
    ],
  },
  {
    label: "You",
    items: [
      {
        testId: "nav-story",
        label: "My Story",
        href: "/me/story",
        icon: "#i-user",
        flag: "myStory",
      },
      {
        testId: "nav-progress",
        label: "My Progress",
        href: "/me/progress",
        icon: "#i-progress",
        flag: "progress",
      },
      { testId: "nav-recent", label: "Recent & Viewed", href: "/me/recent", icon: "#i-clock" },
      {
        testId: "nav-wishlist",
        label: "Wishlist",
        href: "/account/wishlist",
        icon: "#i-heart",
        flag: "wishlist",
      },
      { testId: "nav-orders", label: "Orders", href: "/account/orders", icon: "#i-bag" },
    ],
  },
];

export const SIDEBAR_FOOTER_ITEMS: NavItem[] = [
  { testId: "nav-about", label: "About", href: "/about", icon: "#i-info" },
  { testId: "nav-contact", label: "Contact & Help", href: "/contact", icon: "#i-help" },
];

export function getVisibleSidebarGroups(availableDomains: string[] = []): NavGroup[] {
  const domainSet = new Set(availableDomains.map((d) => d.toLowerCase()));
  return SIDEBAR_GROUPS.map((group) => ({
    label: group.label,
    items: group.items.filter((item) => {
      if (item.flag && !FEATURES[item.flag]) return false;
      if (item.domain && !domainSet.has(item.domain.toLowerCase())) return false;
      return true;
    }),
  })).filter((group) => group.items.length > 0);
}
