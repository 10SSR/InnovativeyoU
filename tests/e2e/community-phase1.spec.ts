import { expect, test } from "@playwright/test";

test.describe("Innovators Community - Phase 1", () => {
  test("home page renders Join the community card with no fake counts", async ({ page }) => {
    await page.goto("/");
    const cta = page.getByTestId("home-join-community-cta");
    await expect(cta).toBeVisible();
    await expect(page.getByText(/50K\+/i)).toHaveCount(0);
  });

  test("community shell renders desktop sidebar and honest empty feed", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/community");
    await expect(page.getByTestId("community-nav-home")).toBeVisible();
    await expect(page.getByTestId("community-nav-explore")).toBeVisible();
    await expect(page.getByTestId("community-nav-create")).toBeVisible();
    await expect(page.getByTestId("community-nav-qa")).toBeVisible();
    await expect(page.getByTestId("community-nav-profile")).toBeVisible();
    await expect(page.getByTestId("community-feed-empty")).toBeVisible();
    await expect(page.getByText(/No posts yet\. Be the first\./i)).toBeVisible();
  });

  test("mobile viewport renders 5-item bottom tab bar and header icons", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/community");
    await expect(page.getByTestId("community-m-tabbar")).toBeVisible();
    await expect(page.getByTestId("community-m-tab-home")).toBeVisible();
    await expect(page.getByTestId("community-m-tab-explore")).toBeVisible();
    await expect(page.getByTestId("community-m-tab-create")).toBeVisible();
    await expect(page.getByTestId("community-m-tab-demos")).toBeVisible();
    await expect(page.getByTestId("community-m-tab-profile")).toBeVisible();
    await expect(page.getByTestId("community-m-messages")).toBeVisible();
    await expect(page.getByTestId("community-m-notifications")).toBeVisible();
  });

  test("explore and Q&A pages show honest empty states when DB is empty", async ({ page }) => {
    await page.goto("/community/explore");
    await expect(page.getByTestId("community-explore-empty")).toBeVisible();

    await page.goto("/community/qa");
    await expect(page.getByTestId("community-qa-empty")).toBeVisible();
    await expect(page.getByTestId("community-qa-ask-btn")).toBeVisible();
  });

  test("create modal opens and prompts signed-out users cleanly", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/community");
    await page.getByTestId("community-nav-create").click();
    await expect(page.getByTestId("community-create-modal")).toBeVisible();
    await page.getByTestId("community-create-close").click();
    await expect(page.getByTestId("community-create-modal")).toBeHidden();
  });

  test("admin moderation queue blocks unauthenticated access", async ({ page }) => {
    await page.goto("/admin/community/reports");
    await expect(page).toHaveURL(/\/sign-in/);
  });
});
