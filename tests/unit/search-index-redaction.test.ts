import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetServerSearchIndex = vi.fn();
const mockGetEffectiveShopMode = vi.fn();

vi.mock("@/lib/search/index-builder", () => ({
  getServerSearchIndex: () => mockGetServerSearchIndex(),
}));

vi.mock("@/lib/shop-mode.server", () => ({
  getEffectiveShopMode: () => mockGetEffectiveShopMode(),
}));

vi.mock("@/lib/security/rate-limit", () => ({
  checkRateLimit: async () => true,
  getClientIp: () => "127.0.0.1",
}));

describe("GET /api/search/index redaction in coming_soon mode", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSearchIndex.mockResolvedValue({
      payload: {
        version: "v1",
        generatedAt: "2027-01-01T00:00:00.000Z",
        categories: [],
        synonyms: {},
        items: [
          {
            id: "product:p1",
            entityId: "p1",
            type: "product",
            slug: "esp32-devkit",
            name: "ESP32 DevKit",
            brand: "Espressif",
            sku: "IYOU-MCU-001",
            categorySlug: "microcontrollers",
            categoryName: "Microcontrollers",
            tags: [],
            tagsText: "",
            shortDescription: "Wi-Fi MCU",
            pricePaise: 49900,
            mrpPaise: 69900,
            priceVerified: true,
            gstRate: 18,
            discountPercent: 28,
            stockQty: 42,
            inStock: true,
            imageUrl: null,
            ratingAvg: 0,
            ratingCount: 0,
            popularityScore: 10,
            createdAt: "2027-01-01T00:00:00.000Z",
          },
        ],
      },
    });
  });

  it("redacts price, mrp, discount, stockQty, and inStock when shopMode is coming_soon", async () => {
    mockGetEffectiveShopMode.mockResolvedValue("coming_soon");
    const { GET } = await import("@/app/api/search/index/route");
    const res = await GET(new Request("http://localhost:3000/api/search/index"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items[0].pricePaise).toBe(0);
    expect(body.items[0].mrpPaise).toBe(0);
    expect(body.items[0].discountPercent).toBe(0);
    expect(body.items[0].stockQty).toBe(0);
    expect(body.items[0].inStock).toBe(false);
  });

  it("preserves prices and stock when shopMode is live", async () => {
    mockGetEffectiveShopMode.mockResolvedValue("live");
    const { GET } = await import("@/app/api/search/index/route");
    const res = await GET(new Request("http://localhost:3000/api/search/index"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.items[0].pricePaise).toBe(49900);
    expect(body.items[0].mrpPaise).toBe(69900);
    expect(body.items[0].stockQty).toBe(42);
    expect(body.items[0].inStock).toBe(true);
  });
});
