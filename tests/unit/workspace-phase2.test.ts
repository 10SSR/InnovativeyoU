import { describe, expect, it, vi, beforeEach } from "vitest";
import fs from "fs";
import path from "path";
import { createInitialStages, LIFECYCLE_STAGES } from "@/lib/workspace/stages";
import { getProjectTemplate, PROJECT_TEMPLATES } from "@/lib/workspace/templates";
import { diffVersions, type ProjectVersionSnapshot } from "@/lib/workspace/versions";

const mockGetCurrentUserAndProfile = vi.fn();
const mockProjectGet = vi.fn();
const mockProjectUpdate = vi.fn();
const mockProjectDelete = vi.fn();
const mockSubSet = vi.fn();
const mockSubGet = vi.fn();

vi.mock("@/lib/security/auth", () => ({
  getCurrentUserAndProfile: (...args: unknown[]) => mockGetCurrentUserAndProfile(...args),
}));

vi.mock("@/lib/firebase/admin", () => ({
  getAdminDb: () => ({
    collection: (name: string) => {
      if (name === "projects") {
        return {
          doc: (id: string) => ({
            id,
            get: mockProjectGet,
            update: mockProjectUpdate,
            delete: mockProjectDelete,
            collection: () => ({
              doc: (subId?: string) => ({
                id: subId ?? "sub-1",
                set: mockSubSet,
                get: mockSubGet,
                delete: vi.fn(),
              }),
            }),
          }),
        };
      }
      return {};
    },
  }),
}));

describe("Phase 2: Lifecycle Stages, Templates, Version Diff & Owner-Only Rules", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initializes all 20 lifecycle stages in order 1..20", () => {
    const stages = createInitialStages();
    expect(LIFECYCLE_STAGES).toHaveLength(20);
    expect(stages).toHaveLength(20);
    expect(stages[0]?.order).toBe(1);
    expect(stages[0]?.status).toBe("in_progress");
    expect(stages[19]?.order).toBe(20);
    expect(stages[19]?.status).toBe("pending");
  });

  it("provides project templates with fallback to blank", () => {
    expect(PROJECT_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    expect(getProjectTemplate("weather-station").category).toBe("iot");
    expect(getProjectTemplate("nonexistent").id).toBe("blank");
  });

  it("diffs BOM and connections between two version snapshots", () => {
    const v1: ProjectVersionSnapshot = {
      id: "v1",
      label: "v1",
      createdAt: "2026-12-01T00:00:00Z",
      bom: [
        { key: "p1", name: "ESP32", qty: 1 },
        { key: "p2", name: "LED", qty: 2 },
      ],
      connections: [
        { key: "c1", fromPart: "ESP32", fromPin: "GPIO2", toPart: "LED", toPin: "ANODE" },
      ],
    };
    const v2: ProjectVersionSnapshot = {
      id: "v2",
      label: "v2",
      createdAt: "2026-12-02T00:00:00Z",
      bom: [
        { key: "p1", name: "ESP32", qty: 1 },
        { key: "p2", name: "LED", qty: 4 },
        { key: "p3", name: "Resistor 220R", qty: 4 },
      ],
      connections: [
        { key: "c1", fromPart: "ESP32", fromPin: "GPIO2", toPart: "LED", toPin: "ANODE" },
        { key: "c2", fromPart: "LED", fromPin: "CATHODE", toPart: "ESP32", toPin: "GND" },
      ],
    };

    const diff = diffVersions(v1, v2);
    expect(diff.bomAdded).toHaveLength(1);
    expect(diff.bomAdded[0]?.name).toBe("Resistor 220R");
    expect(diff.bomRemoved).toHaveLength(0);
    expect(diff.bomChanged).toEqual([{ key: "p2", name: "LED", fromQty: 2, toQty: 4 }]);
    expect(diff.connectionsAdded).toHaveLength(1);
    expect(diff.connectionsRemoved).toHaveLength(0);
  });

  it("enforces owner-only rules in firestore.rules for projects, subcollections, parts_pins, and layouts", () => {
    const rules = fs.readFileSync(path.resolve(process.cwd(), "firestore.rules"), "utf8");
    expect(rules).toContain("function isProjectOwner(projectId)");
    expect(rules).toContain("match /{subcollection}/{docId}");
    expect(rules).toContain("allow read, write: if isProjectOwner(projectId)");
    expect(rules).toContain("subcollection in [");
    expect(rules).toContain("'toolState'");
    expect(rules).toContain("match /parts_pins/{sku}");
    expect(rules).toContain("allow write: if isAdmin();");
    expect(rules).toContain("match /users/{userId}/workspaceLayouts/{layoutId}");
  });

  it("blocks guests and cross-user access on project lifecycle & delete routes", async () => {
    const { PATCH, POST } = await import("@/app/api/workspace/projects/[id]/lifecycle/route");
    const { DELETE } = await import("@/app/api/workspace/projects/[id]/route");

    // 1. Guest gets 401
    mockGetCurrentUserAndProfile.mockResolvedValueOnce({ user: null, profile: null });
    const guestRes = await PATCH(
      new Request("http://localhost/api/workspace/projects/p1/lifecycle", {
        method: "PATCH",
        body: JSON.stringify({ kind: "stage", stageId: "stage-1", status: "done" }),
      }),
      { params: Promise.resolve({ id: "p1" }) }
    );
    expect(guestRes.status).toBe(401);

    // 2. User B cannot access User A's project
    mockGetCurrentUserAndProfile.mockResolvedValue({ user: { id: "user-b" }, profile: null });
    mockProjectGet.mockResolvedValue({
      exists: true,
      data: () => ({ user_id: "user-a", name: "Secret Rover" }),
    });

    const crossPost = await POST(
      new Request("http://localhost/api/workspace/projects/p1/lifecycle", {
        method: "POST",
        body: JSON.stringify({ kind: "lesson", title: "X", whatHappened: "Y" }),
      }),
      { params: Promise.resolve({ id: "p1" }) }
    );
    expect(crossPost.status).toBe(404);

    const crossDelete = await DELETE(
      new Request("http://localhost/api/workspace/projects/p1", { method: "DELETE" }),
      { params: Promise.resolve({ id: "p1" }) }
    );
    expect(crossDelete.status).toBe(404);
    expect(mockProjectDelete).not.toHaveBeenCalled();

    // 3. Owner skipping a stage without reason gets 400
    mockGetCurrentUserAndProfile.mockResolvedValue({ user: { id: "user-a" }, profile: null });
    const skipRes = await PATCH(
      new Request("http://localhost/api/workspace/projects/p1/lifecycle", {
        method: "PATCH",
        body: JSON.stringify({ kind: "stage", stageId: "stage-16", status: "skipped", skipReason: "" }),
      }),
      { params: Promise.resolve({ id: "p1" }) }
    );
    expect(skipRes.status).toBe(400);
  });
});
