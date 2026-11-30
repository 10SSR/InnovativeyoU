import { test, expect } from "@playwright/test";

test.describe("InnovativeyoU Critical Flows", () => {
  test("homepage renders brand and positioning", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Idea to working prototype")).toBeVisible();
    await expect(page.getByRole("link", { name: "InnovativeyoU Home" })).toBeVisible();
  });

  test("unauthenticated user is redirected from /admin to /sign-in", async ({ page }) => {
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test("compatibility page loads", async ({ page }) => {
    await page.goto("/compatibility");
    await expect(
      page.getByRole("heading", { name: "Component Compatibility Checker" })
    ).toBeVisible();
  });
});
