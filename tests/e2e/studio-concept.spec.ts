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
    await expect(
      page.getByTestId("studio-draft-preview").getByText("Concept model. Sizes are approximate.").first()
    ).toBeVisible();

    // Raw JSON is hidden by default and toggles open
    await expect(page.getByTestId("studio-spec-json")).toBeHidden();
    await page.getByTestId("studio-spec-toggle-json").click();
    await expect(page.getByTestId("studio-spec-json")).toBeVisible();
  });

  test("generates F1 STYLED RC CAR concept, shows What I assumed + Make it more detailed, and never shows Simplify", async ({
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
          salvaged: true,
          fallbackUsed: true,
          ladderStep: "archetype_fallback",
          referenceId: "REF-TEST-F1",
          spec: {
            specVersion: 1,
            title: "F1 Styled RC Car",
            summary: "F1 STYLED RC CAR — Narrow chassis F1 RC car with wings, axle, and electronics.",
            units: "mm",
            assumptions: [
              "Used a standard RC Car layout because the detailed design could not be validated.",
              "Concept model. Sizes are approximate.",
            ],
            openQuestions: ["Want to add an SG90 steering servo?"],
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

    // Never show "Simplify the idea"
    await expect(page.getByText(/simplify the idea/i)).toHaveCount(0);
    await expect(page.getByTestId("studio-idea-simplify")).toHaveCount(0);

    // Show calm "What I assumed" list + "Make it more detailed" button
    await expect(page.getByTestId("studio-what-i-assumed")).toBeVisible();
    await expect(page.getByTestId("studio-make-detailed")).toBeVisible();

    await page.screenshot({ path: "docs/workspace/studio-proof/01-f1-fallback-concept.png", fullPage: true });
  });

  test("shows honest server error on HTTP 500 HTML (never blames connection) and preserves typed idea", async ({
    page,
  }) => {
    await page.route("**/api/studio/plan", async (route) => {
      await route.fulfill({
        status: 500,
        contentType: "text/html",
        body: "<html><body><h1>Internal Server Error</h1></body></html>",
      });
    });

    await page.goto("/workspace/studio");
    await page.getByTestId("studio-idea-input").fill("DRONE");
    await page.getByTestId("studio-idea-submit").click();

    const alert = page.getByTestId("studio-idea-error");
    await expect(alert).toBeVisible();
    await expect(alert).toContainText("Something went wrong on our side");
    await expect(alert).not.toContainText(/check your connection/i);
    await expect(alert).not.toContainText(/simplify/i);
    await expect(page.getByTestId("studio-error-ref")).toBeVisible();
    await expect(page.getByTestId("studio-idea-input")).toHaveValue("DRONE");

    await page.screenshot({ path: "docs/workspace/studio-proof/04-honest-server-500.png" });
  });

  test("shows connection message ONLY when fetch AND health check fail, and keeps idea", async ({
    page,
  }) => {
    await page.route("**/api/studio/health", async (route) => {
      await route.abort("failed");
    });
    await page.route("**/api/studio/plan", async (route) => {
      await route.abort("failed");
    });

    await page.goto("/workspace/studio");
    await page.getByTestId("studio-idea-input").fill("Obstacle avoiding robot");
    await page.getByTestId("studio-idea-submit").click();

    const alert = page.getByTestId("studio-idea-error");
    await expect(alert).toBeVisible({ timeout: 10000 });
    await expect(alert).toContainText("Check your connection");
    await expect(alert).not.toContainText(/simplify/i);
    await expect(page.getByTestId("studio-idea-retry")).toBeVisible();
    await expect(page.getByTestId("studio-error-ref")).toBeVisible();
    await expect(page.getByTestId("studio-idea-input")).toHaveValue("Obstacle avoiding robot");

    await page.screenshot({ path: "docs/workspace/studio-proof/02-infra-error-ref.png" });
  });

  test("shows friendly conversational reply with 3 tappable example ideas for nonsense input", async ({
    page,
  }) => {
    await page.route("**/api/studio/plan", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          needsMoreInfo: true,
          conversational: true,
          reason: "That didn't look like a project idea yet. Pick one of these examples:",
          questions: [
            "Obstacle-avoiding robot car with Arduino Uno",
            "Quadcopter drone with ESP32 and FPV camera",
            "Weather station with ESP32 and OLED display",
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
    await expect(suggestions).toHaveCount(3);
    await page.screenshot({ path: "docs/workspace/studio-proof/03-conversational-reply.png" });

    await suggestions.first().click();
    await expect(page.getByTestId("studio-idea-input")).toHaveValue(/Obstacle-avoiding robot car/);
  });
});
