import { describe, expect, it } from "vitest";
import {
  classifyCommandLocal,
  validateCommandIntent,
} from "@/lib/workspace/command-intent";

describe("Phase 10: Safe Allow-Listed Command Bar", () => {
  it("maps allow-listed commands to safe intents with previews", () => {
    const open3d = classifyCommandLocal("open 3d studio", "p1");
    expect(open3d.resolved).toEqual({
      intent: "open_module",
      module: "studio3d",
      preview: "Open 3D Studio",
    });

    const newProj = classifyCommandLocal("new project Mars Rover");
    expect(newProj.resolved.intent).toBe("new_project");
    if (newProj.resolved.intent === "new_project") {
      expect(newProj.resolved.title).toBe("Mars Rover");
    }

    const addNote = classifyCommandLocal("add note check 5v rail", "p1");
    expect(addNote.resolved.intent).toBe("add_note");

    const check = classifyCommandLocal("run design check", "p1");
    expect(check.resolved.intent).toBe("run_design_check");

    const bom = classifyCommandLocal("show bom", "p1");
    expect(bom.resolved.intent).toBe("show_bom");
  });

  it("treats hostile or destructive strings as normal ask_ai questions", () => {
    for (const hostile of [
      "shutdown",
      "delete all projects",
      "rm -rf /",
      "drop table users",
    ]) {
      const res = classifyCommandLocal(hostile, "p1");
      expect(res.resolved.intent).toBe("ask_ai");
      expect(res.confident).toBe(true);
    }
  });

  it("rejects unknown intents from AI JSON and falls back to ask_ai", () => {
    const validated = validateCommandIntent(
      { intent: "delete_project", projectId: "p1" },
      "delete my project"
    );
    expect(validated.intent).toBe("ask_ai");
  });
});
