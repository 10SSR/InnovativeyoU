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
    await expect(page.getByTestId("studio-draft-preview").getByText("Concept model. Sizes are approximate.")).toBeVisible();

    // Raw JSON is hidden by default and toggles open
    await expect(page.getByTestId("studio-spec-json")).toBeHidden();
    await page.getByTestId("studio-spec-toggle-json").click();
    await expect(page.getByTestId("studio-spec-json")).toBeVisible();
  });

  test("generates F1 STYLED RC CAR concept and reaches drawing screen (mocked normalized output)", async ({
    page,
  }) => {
    await page.route("**/api/studio/plan", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          saved: false,
          attempts: 1,
          repairAttempts: 0,
          salvaged: false,
          spec: {
            specVersion: 1,
            title: "F1-Styled RC Car",
            summary: "Narrow chassis F1 RC car with wings, axle, and electronics.",
            units: "mm",
            assumptions: ["Approximate concept dimensions"],
            openQuestions: [],
            parts: [
              {
                id: "p1",
                libraryKey: "chassis_plate",
                sku: null,
                label: "Main chassis",
                role: "structure",
                size: [220, 4, 72],
                position: [0, 18, 0],
                rotation: [0, 0, 0],
                notes: "",
              },
              {
                id: "p2",
                libraryKey: "wing_plate",
                sku: null,
                label: "Front wing",
                role: "structure",
                generic: true,
                size: [140, 4, 34],
                position: [118, 12, 0],
                rotation: [0, 0, 0],
                notes: "",
              },
              {
                id: "p3",
                libraryKey: "shell_body",
                sku: null,
                label: "F1 body shell",
                role: "structure",
                generic: true,
                size: [210, 38, 66],
                position: [0, 38, 0],
                rotation: [0, 0, 0],
                notes: "",
              },
            ],
            connections: [
              { from: "p2", to: "p1", type: "bolt", note: "Normalized from bolted" },
              { from: "p3", to: "p1", type: "clip", note: "Removable shell" },
            ],
            animations: [],
          },
          catalogueByKey: {},
        }),
      });
    });

    await page.goto("/workspace/studio");
    const input = page.getByTestId("studio-idea-input");
    await input.fill("F1 STYLED");
    await input.press("Shift+Enter");
    await input.type("RC CAR");
    await expect(input).toHaveValue("F1 STYLED\nRC CAR");
    await input.press("Enter");

    await expect(page.getByTestId("studio-draft-preview")).toBeVisible();
    await expect(page.getByTestId("studio-drawing-panel")).toBeVisible();
    await expect(page.getByTestId("studio-connections-list")).toBeVisible();
    await expect(page.getByTestId("studio-connections-list")).toContainText("Bolt / nut");
  });

  test("shows friendly error with Try again and Simplify buttons (never raw Zod text)", async ({
    page,
  }) => {
    await page.route("**/api/studio/plan", async (route) => {
      await route.fulfill({
        status: 422,
        contentType: "application/json",
        body: JSON.stringify({
          error:
            "I couldn't turn that idea into a clean concept drawing yet. Try again or simplify the idea with fewer parts.",
          details: "At parts.0.size.0: Size must be at least 1 mm",
          attempts: 3,
          code: "PLANNER_INVALID_SPEC",
        }),
      });
    });

    await page.goto("/workspace/studio");
    await page.getByTestId("studio-idea-input").fill("Impossible concept test");
    await page.getByTestId("studio-idea-submit").click();

    const alert = page.getByTestId("studio-idea-error");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("couldn't turn that idea into a clean concept drawing");
    await expect(alert).not.toContainText("Invalid option");
    await expect(alert).not.toContainText("expected one of");
    await expect(page.getByTestId("studio-idea-retry")).toBeVisible();
    await expect(page.getByTestId("studio-idea-simplify")).toBeVisible();
    await expect(page.getByTestId("studio-error-details")).toBeVisible();
  });

  test("shows tappable suggestions when Planner returns needsMoreInfo", async ({ page }) => {
    await page.route("**/api/studio/plan", async (route) => {
      await route.fulfill({
        status: 422,
        contentType: "application/json",
        body: JSON.stringify({
          needsMoreInfo: true,
          reason: "Tell me a bit more so I can draw the right concept.",
          questions: [
            "Is it a wheeled robot or stationary gadget?",
            "Roughly how large should it be?",
          ],
          code: "NEEDS_MORE_INFO",
        }),
      });
    });

    await page.goto("/workspace/studio");
    await page.getByTestId("studio-idea-input").fill("asdf");
    await page.getByTestId("studio-idea-submit").click();

    await expect(page.getByTestId("studio-needs-more-info")).toBeVisible();
    const suggestions = page.getByTestId("studio-clarify-suggestion");
    await expect(suggestions).toHaveCount(2);
    await suggestions.first().click();
    await expect(page.getByTestId("studio-idea-input")).toHaveValue(/wheeled robot/);
  });
});
