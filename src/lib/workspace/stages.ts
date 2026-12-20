export type StageStatus = "pending" | "in_progress" | "done" | "skipped";

export interface StageChecklistItem {
  id: string;
  label: string;
  done: boolean;
}

export interface ProjectStage {
  id: string;
  stageKey: string;
  order: number;
  title: string;
  description: string;
  status: StageStatus;
  skipReason: string | null;
  checklist: StageChecklistItem[];
  notes: string;
  doneAt: string | null;
}

export interface StageDefinition {
  stageKey: string;
  order: number;
  title: string;
  description: string;
  defaultChecklist: string[];
}

export const LIFECYCLE_STAGES: StageDefinition[] = [
  {
    stageKey: "mission_requirements",
    order: 1,
    title: "Mission and requirements",
    description: "Define target size, weight, runtime, budget, environment, and quantity.",
    defaultChecklist: [
      "Record target dimensions and weight limit",
      "Set runtime, budget, and operating environment",
    ],
  },
  {
    stageKey: "research_sketch",
    order: 2,
    title: "Research and sketch",
    description: "Explore prior art, architecture block diagram, and mechanical layout sketch.",
    defaultChecklist: ["Draw system block diagram", "Note key interfaces and constraints"],
  },
  {
    stageKey: "risk_poc_plan",
    order: 3,
    title: "Risk list and PoC plan",
    description: "Identify what is most likely to fail and plan a quick proof-of-concept.",
    defaultChecklist: ["List top 3 technical risks", "Define proof-of-concept verification"],
  },
  {
    stageKey: "feasibility_maths",
    order: 4,
    title: "Feasibility maths",
    description: "Calculate power, current, torque, runtime, and thermal dissipation.",
    defaultChecklist: ["Estimate peak and average current", "Check battery runtime and heat"],
  },
  {
    stageKey: "part_selection",
    order: 5,
    title: "Part selection with backups",
    description: "Select primary components and identify drop-in backup alternatives.",
    defaultChecklist: ["Add primary parts to BOM", "Note backup alternatives for key parts"],
  },
  {
    stageKey: "circuit_design",
    order: 6,
    title: "Circuit design",
    description: "Define pin-to-pin wiring, logic levels, and run electrical design checks.",
    defaultChecklist: ["Map all power, ground, and signal connections", "Run Design Checks"],
  },
  {
    stageKey: "breadboard_poc",
    order: 7,
    title: "Proof-of-concept on a breadboard",
    description: "Wire subsystems on a breadboard and verify basic sensor/actuator behaviour.",
    defaultChecklist: ["Test power rails before connecting MCU", "Verify each peripheral"],
  },
  {
    stageKey: "firmware",
    order: 8,
    title: "Firmware",
    description: "Write, compile, and flash control firmware with pinout matching the wiring.",
    defaultChecklist: ["Verify pin definitions match wiring", "Test edge cases and watchdogs"],
  },
  {
    stageKey: "mechanical_3d",
    order: 9,
    title: "3D and mechanical design",
    description: "Model enclosure, mounts, clearances, and cable routing.",
    defaultChecklist: ["Check board and battery clearances", "Verify fastener and port cutouts"],
  },
  {
    stageKey: "design_review",
    order: 10,
    title: "Design review",
    description: "Review BOM, wiring, firmware, and mechanical fit before ordering or printing.",
    defaultChecklist: ["Confirm zero unresolved fail checks", "Save a version snapshot"],
  },
  {
    stageKey: "prototype_print",
    order: 11,
    title: "Prototype print",
    description: "3D print or fabricate the first mechanical prototype and test fit parts.",
    defaultChecklist: ["Check tolerances and mounting holes", "Note fit adjustments"],
  },
  {
    stageKey: "order_parts",
    order: 12,
    title: "Order parts",
    description: "Verify stock, quantities, and place orders for missing BOM lines.",
    defaultChecklist: ["Check BOM shortage list", "Confirm delivery dates"],
  },
  {
    stageKey: "assemble",
    order: 13,
    title: "Assemble",
    description: "Solder or crimp harnesses, mount electronics, and close the enclosure.",
    defaultChecklist: ["Inspect solder joints for shorts", "Verify strain relief on wires"],
  },
  {
    stageKey: "test",
    order: 14,
    title: "Test",
    description: "Run the written pass/fail test plan and record measured numbers.",
    defaultChecklist: ["Execute all functional tests", "Record measured vs target values"],
  },
  {
    stageKey: "debug",
    order: 15,
    title: "Debug",
    description: "Isolate and resolve hardware, power, or firmware issues systematically.",
    defaultChecklist: ["Log symptoms and root causes", "Verify fix without regressions"],
  },
  {
    stageKey: "custom_pcb",
    order: 16,
    title: "Custom PCB (optional)",
    description: "Design schematic and PCB layout if moving beyond perfboard/modules.",
    defaultChecklist: ["Run ERC and DRC", "Verify footprint pinouts"],
  },
  {
    stageKey: "final_finish",
    order: 17,
    title: "Final finish",
    description: "Label ports, tidy wiring, and apply final mechanical finish.",
    defaultChecklist: ["Label power input polarity", "Secure loose cables"],
  },
  {
    stageKey: "reliability_testing",
    order: 18,
    title: "Reliability and user testing",
    description: "Run endurance, thermal, low-battery, and real-world user tests.",
    defaultChecklist: ["Complete endurance run", "Log user testing feedback"],
  },
  {
    stageKey: "document",
    order: 19,
    title: "Document",
    description: "Compile wiring, BOM, code, test results, and lessons learned.",
    defaultChecklist: ["Export build documentation", "Record lessons learned"],
  },
  {
    stageKey: "iterate_v2",
    order: 20,
    title: "Iterate (v2)",
    description: "Capture improvements and cost/weight optimizations for the next revision.",
    defaultChecklist: ["List v2 changes", "Archive v1 snapshot"],
  },
];

export function createInitialStages(): ProjectStage[] {
  return LIFECYCLE_STAGES.map((def, idx) => ({
    id: `stage-${def.order}`,
    stageKey: def.stageKey,
    order: def.order,
    title: def.title,
    description: def.description,
    status: idx === 0 ? "in_progress" : "pending",
    skipReason: null,
    checklist: def.defaultChecklist.map((label, cIdx) => ({
      id: `s${def.order}-c${cIdx + 1}`,
      label,
      done: false,
    })),
    notes: "",
    doneAt: null,
  }));
}
