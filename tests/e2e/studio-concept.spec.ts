import { test, expect } from "@playwright/test";

test.describe("3D Concept Studio", () => {
  test("loads landing page, opens sample concept, and displays parts table with approximate disclaimer", async ({
    page,
  }) => {
    await page.goto("/workspace/studio");
    await expect(page.getByTestId("studio-idea-form")).toBeVisible();
    await expect(page.getByTestId("studio-idea-input")).toBeVisible();
    await expect(page.getByTestId("studio-idea-submit")).toBeVisible();

    await page.getByTestId("studio-sample-0").click();
    await expect(page.getByTestId("studio-draft-preview")).toBeVisible();
    await expect(page.getByTestId("studio-parts-table")).toBeVisible();
    await expect(page.getByText("Concept model. Sizes are approximate.")).toBeVisible();

    // Raw JSON is hidden by default and toggles open
    await expect(page.getByTestId("studio-spec-json")).toBeHidden();
    await page.getByTestId("studio-spec-toggle-json").click();
    await expect(page.getByTestId("studio-spec-json")).toBeVisible();
  });
});
