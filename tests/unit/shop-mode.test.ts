import { describe, it, expect, vi, beforeEach } from "vitest";
import { getShopMode, isShopLive, getDisplayPrice, isPriceVerified } from "@/lib/shop-mode";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({
    collection: () => ({
      doc: () => ({
        get: async () => ({ exists: false }),
      }),
    }),
  }),
}));

vi.mock("@/lib/security/auth", () => ({
  getCurrentUserAndProfile: async () => ({ user: null, profile: null }),
  requireAdminUser: async () => null,
}));

describe("shop-mode helpers", () => {
  beforeEach(() => {
    delete process.env.SHOP_MODE;
    delete process.env.NEXT_PUBLIC_SHOP_MODE;
  });

  it("defaults to coming_soon when env is unset", () => {
    expect(getShopMode()).toBe("coming_soon");
    expect(isShopLive()).toBe(false);
  });

  it("respects explicit override", () => {
    expect(getShopMode("live")).toBe("live");
    expect(isShopLive("live")).toBe(true);
    expect(getShopMode("coming_soon")).toBe("coming_soon");
    expect(isShopLive("coming_soon")).toBe(false);
  });

  it("getDisplayPrice returns null when coming_soon even if priceVerified is true", () => {
    expect(
      getDisplayPrice({ price_paise: 50000, mrp_paise: 60000, priceVerified: true }, "coming_soon")
    ).toBeNull();
  });

  it("getDisplayPrice returns null when live but priceVerified is false or missing", () => {
    expect(getDisplayPrice({ price_paise: 50000, priceVerified: false }, "live")).toBeNull();
    expect(getDisplayPrice({ price_paise: 50000 }, "live")).toBeNull();
  });

  it("getDisplayPrice returns formatted price ONLY when live AND priceVerified is true", () => {
    const res = getDisplayPrice(
      { price_paise: 49900, mrp_paise: 59900, priceVerified: true },
      "live"
    );
    expect(res).not.toBeNull();
    expect(res?.pricePaise).toBe(49900);
    expect(res?.mrpPaise).toBe(59900);
    expect(res?.formatted).toContain("499");
  });

  it("isPriceVerified checks boolean strictly", () => {
    expect(isPriceVerified({ priceVerified: true })).toBe(true);
    expect(isPriceVerified({ priceVerified: false })).toBe(false);
    expect(isPriceVerified(null)).toBe(false);
  });
});

describe("server-side shop_not_live guards", () => {
  beforeEach(() => {
    delete process.env.SHOP_MODE;
    delete process.env.NEXT_PUBLIC_SHOP_MODE;
  });

  it("blocks GET and PUT /api/cart with 403 shop_not_live", async () => {
    const { GET, PUT } = await import("@/app/api/cart/route");
    const getRes = await GET();
    expect(getRes.status).toBe(403);
    expect((await getRes.json()).error).toBe("shop_not_live");

    const putRes = await PUT(
      new Request("http://localhost/api/cart", {
        method: "PUT",
        body: JSON.stringify({ items: [] }),
      })
    );
    expect(putRes.status).toBe(403);
    expect((await putRes.json()).error).toBe("shop_not_live");
  });

  it("blocks POST /api/checkout/create-order with 403 shop_not_live", async () => {
    const { POST } = await import("@/app/api/checkout/create-order/route");
    const res = await POST(
      new Request("http://localhost/api/checkout/create-order", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("shop_not_live");
  });

  it("blocks POST /api/checkout/verify with 403 shop_not_live", async () => {
    const { POST } = await import("@/app/api/checkout/verify/route");
    const res = await POST(
      new Request("http://localhost/api/checkout/verify", {
        method: "POST",
        body: JSON.stringify({}),
      })
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("shop_not_live");
  });

  it("blocks POST /api/coupons/validate with 403 shop_not_live", async () => {
    const { POST } = await import("@/app/api/coupons/validate/route");
    const res = await POST(
      new Request("http://localhost/api/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ code: "TEST", subtotalPaise: 10000 }),
      })
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("shop_not_live");
  });

  it("blocks POST /api/webhooks/razorpay with 403 shop_not_live", async () => {
    const { POST } = await import("@/app/api/webhooks/razorpay/route");
    const res = await POST(
      new Request("http://localhost/api/webhooks/razorpay", {
        method: "POST",
        body: "{}",
      })
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe("shop_not_live");
  });

  it("blocks GET and POST /api/wishlist with 403 shop_not_live", async () => {
    const { GET, POST } = await import("@/app/api/wishlist/route");
    const getRes = await GET();
    expect(getRes.status).toBe(403);
    expect((await getRes.json()).error).toBe("shop_not_live");

    const postRes = await POST(
      new Request("http://localhost/api/wishlist", {
        method: "POST",
        body: JSON.stringify({ productId: "p1" }),
      })
    );
    expect(postRes.status).toBe(403);
    expect((await postRes.json()).error).toBe("shop_not_live");
  });
});
