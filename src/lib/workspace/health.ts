import type { Product, Project } from "@/types/domain";
import { evaluateCompatibility } from "@/lib/compat/engine";

export interface ProjectHealthMetrics {
  plan: { done: number; total: number };
  designChecks: { passed: number; total: number; failed: number };
  parts: { inStock: number; total: number };
  tests: { passed: number; total: number };
}

export interface UpcomingEntry {
  id: string;
  projectId: string;
  projectName: string;
  label: string;
  kind: "due_date" | "next_step";
  dueDate?: string;
}

export interface BomItemInput {
  id: string;
  quantity: number;
  product: Product | null;
}

export function computeProjectHealth(
  project: Project | null,
  bomItems: BomItemInput[],
  testStats?: { passed: number; total: number }
): ProjectHealthMetrics | null {
  if (!project) return null;

  const checklist = Array.isArray(project.checklist) ? project.checklist : [];
  const planDone = checklist.filter((c) => c.done).length;
  const planTotal = checklist.length;

  const validBom = bomItems.filter((item) => item.product !== null);
  const partsTotal = validBom.length;
  const partsInStock = validBom.filter(
    (item) =>
      item.product &&
      (item.product.availability === "in_stock" || item.product.stock_qty >= item.quantity)
  ).length;

  let checksPassed = 0;
  let checksFailed = 0;
  let checksTotal = 0;

  if (validBom.length > 0) {
    const report = evaluateCompatibility(
      validBom.map((item) => ({
        id: item.product!.id,
        slug: item.product!.slug,
        name: item.product!.name,
        quantity: item.quantity,
        electrical: item.product!.product_electrical ?? null,
      }))
    );
    checksTotal = report.checks.length;
    checksPassed = report.checks.filter((c) => c.verdict === "verified").length;
    checksFailed = report.checks.filter((c) => c.verdict === "incompatible").length;
  }

  return {
    plan: { done: planDone, total: planTotal },
    designChecks: { passed: checksPassed, total: checksTotal, failed: checksFailed },
    parts: { inStock: partsInStock, total: partsTotal },
    tests: {
      passed: testStats?.passed ?? 0,
      total: testStats?.total ?? 0,
    },
  };
}

export function computeUpcoming(
  projects: (Project & { dueDate?: string | null; due_date?: string | null })[]
): UpcomingEntry[] {
  const entries: UpcomingEntry[] = [];

  for (const project of projects) {
    const due = project.dueDate ?? project.due_date ?? null;
    if (due) {
      entries.push({
        id: `due-${project.id}`,
        projectId: project.id,
        projectName: project.name,
        label: `Target date: ${due.slice(0, 10)}`,
        kind: "due_date",
        dueDate: due,
      });
    }

    const nextTask = (project.checklist ?? []).find((c) => !c.done);
    if (nextTask) {
      entries.push({
        id: `step-${project.id}-${nextTask.id}`,
        projectId: project.id,
        projectName: project.name,
        label: nextTask.label,
        kind: "next_step",
      });
    }
  }

  return entries.slice(0, 6);
}

export function computeNextBestStep(
  project: Project | null,
  health: ProjectHealthMetrics | null
): string {
  if (!project || !health) {
    return "Start a new project to track your plan, parts, and design checks.";
  }
  if (health.parts.total === 0) {
    return "Your BOM has no parts yet. Add components to check power and pin compatibility.";
  }
  if (health.designChecks.failed > 0) {
    return `${health.designChecks.failed} design check${health.designChecks.failed === 1 ? "" : "s"} flagged an issue. Review compatibility before wiring.`;
  }
  const nextTask = (project.checklist ?? []).find((c) => !c.done);
  if (nextTask) {
    return `Next plan step: ${nextTask.label}.`;
  }
  if (health.parts.inStock < health.parts.total) {
    const missing = health.parts.total - health.parts.inStock;
    return `${missing} BOM line${missing === 1 ? " is" : "s are"} not yet in stock. Review your parts list.`;
  }
  return "All tracked plan items and BOM checks are up to date.";
}

export function getGreeting(hour: number, firstName: string): string {
  const cleanName = firstName.trim() || "Builder";
  if (hour >= 5 && hour < 12) return `Good morning, ${cleanName}.`;
  if (hour >= 12 && hour < 17) return `Good afternoon, ${cleanName}.`;
  return `Good evening, ${cleanName}.`;
}
