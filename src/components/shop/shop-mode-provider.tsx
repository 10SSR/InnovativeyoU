"use client";

import { createContext, useContext, type ReactNode } from "react";
import { getShopMode, type ShopMode } from "@/lib/shop-mode";

const ShopModeContext = createContext<ShopMode>("coming_soon");

export function ShopModeProvider({
  initialMode,
  children,
}: {
  initialMode: ShopMode;
  children: ReactNode;
}) {
  return <ShopModeContext.Provider value={initialMode}>{children}</ShopModeContext.Provider>;
}

export function useShopMode(): ShopMode {
  return useContext(ShopModeContext) ?? getShopMode();
}

export function useIsShopLive(): boolean {
  return useShopMode() === "live";
}
