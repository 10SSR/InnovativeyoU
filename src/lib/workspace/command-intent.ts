import { z } from "zod";

export const ALLOWED_MODULES = [
  "design_checks",
  "wiring",
  "studio3d",
  "code",
  "simulator",
  "components",
  "debug",
  "tests",
  "lifecycle",
] as const;

export type AllowedModuleName = (typeof ALLOWED_MODULES)[number];

export const CommandIntentSchema = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("open_module"),
    module: z.enum(ALLOWED_MODULES),
    preview: z.string(),
  }),
  z.object({
    intent: z.literal("new_project"),
    title: z.string().max(120).optional(),
    preview: z.string(),
  }),
  z.object({
    intent: z.literal("add_note"),
    text: z.string().min(1).max(1000),
    preview: z.string(),
  }),
  z.object({
    intent: z.literal("run_design_check"),
    projectId: z.string().optional(),
    preview: z.string(),
  }),
  z.object({
    intent: z.literal("show_bom"),
    projectId: z.string().optional(),
    preview: z.string(),
  }),
  z.object({
    intent: z.literal("ask_ai"),
    text: z.string(),
    preview: z.string(),
  }),
]);

export type CommandIntent = z.infer<typeof CommandIntentSchema>;

const DESTRUCTIVE_OR_SYSTEM_RE =
  /\b(shutdown|reboot|delete\s+all|drop\s+table|rm\s+-rf|format\s+c:|exec|shell|eval)\b/i;

const MODULE_KEYWORDS: { module: AllowedModuleName; label: string; patterns: RegExp[] }[] = [
  { module: "studio3d", label: "3D Studio", patterns: [/\b3d\b/i, /3d\s*studio/i, /\bslicer\b/i] },
  { module: "code", label: "Code Studio", patterns: [/code\s*studio/i, /open\s+editor/i, /\bfirmware\b/i] },
  { module: "simulator", label: "Simulator", patterns: [/\bsimulator\b/i, /run\s+sim/i] },
  { module: "wiring", label: "Wiring Diagram", patterns: [/wiring\s*diagram/i, /\bblueprint\b/i, /\bschematic\b/i] },
  { module: "debug", label: "Debug Assistant", patterns: [/debug\s*assistant/i, /\btroubleshoot/i] },
  { module: "tests", label: "Test Plan", patterns: [/test\s*plan/i, /open\s+tests/i] },
  { module: "lifecycle", label: "Lifecycle Stages", patterns: [/\blifecycle\b/i, /\bstages\b/i] },
];

export function classifyCommandLocal(
  rawText: string,
  activeProjectId?: string | null
): { resolved: CommandIntent; confident: boolean } {
  const text = rawText.trim();
  if (!text) {
    return {
      resolved: { intent: "ask_ai", text: "", preview: "Ask IU Core" },
      confident: true,
    };
  }

  // Never match destructive or system commands to any action
  if (DESTRUCTIVE_OR_SYSTEM_RE.test(text)) {
    return {
      resolved: { intent: "ask_ai", text, preview: "Ask IU Core" },
      confident: true,
    };
  }

  const lower = text.toLowerCase();

  // new_project(title?)
  const newProjMatch = text.match(/^(?:new|create)\s+project(?:\s+(.+))?$/i);
  if (newProjMatch) {
    const title = newProjMatch[1]?.trim();
    return {
      resolved: {
        intent: "new_project",
        ...(title ? { title } : {}),
        preview: title ? `New project: ${title}` : "Open New Project form",
      },
      confident: true,
    };
  }

  // add_note(text)
  const noteMatch = text.match(/^add\s+note[:\s]+(.+)$/i);
  if (noteMatch && noteMatch[1]?.trim()) {
    const noteText = noteMatch[1].trim();
    return {
      resolved: {
        intent: "add_note",
        text: noteText,
        preview: `Add note: "${noteText.slice(0, 40)}"`,
      },
      confident: true,
    };
  }

  // run_design_check(projectId)
  if (/^(?:run|check)\s+design\s*check/i.test(lower) || /^design\s*check$/i.test(lower)) {
    return {
      resolved: {
        intent: "run_design_check",
        projectId: activeProjectId ?? undefined,
        preview: "Open Design Checks",
      },
      confident: true,
    };
  }

  // show_bom(projectId)
  if (/^(?:show|open)\s+(?:bom|parts)/i.test(lower)) {
    return {
      resolved: {
        intent: "show_bom",
        projectId: activeProjectId ?? undefined,
        preview: "Open BOM & Parts",
      },
      confident: true,
    };
  }

  // open_module(name)
  if (/^(?:open|go\s+to|launch|show)\s+/i.test(lower)) {
    for (const entry of MODULE_KEYWORDS) {
      if (entry.patterns.some((re) => re.test(text))) {
        return {
          resolved: {
            intent: "open_module",
            module: entry.module,
            preview: `Open ${entry.label}`,
          },
          confident: true,
        };
      }
    }
  }

  return {
    resolved: { intent: "ask_ai", text, preview: "Ask IU Core" },
    confident: false,
  };
}

export function validateCommandIntent(rawJson: unknown, originalText: string): CommandIntent {
  const parsed = CommandIntentSchema.safeParse(rawJson);
  if (parsed.success) return parsed.data;
  return { intent: "ask_ai", text: originalText, preview: "Ask IU Core" };
}
