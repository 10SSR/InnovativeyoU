"use client";

import Link from "next/link";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Blocks,
  Bot,
  Box,
  Calculator,
  Camera,
  Code2,
  Cpu,
  FileText,
  Gamepad2,
  Layers,
  Move,
  Printer,
  Ruler,
  Shield,
} from "lucide-react";
import {
  MINI_TOOL_GROUPS,
  getRegisteredTool,
  getToolsByGroup,
  type MiniToolRegistryEntry,
} from "@/lib/mini/registry";

function renderIcon(iconName: MiniToolRegistryEntry["iconName"]) {
  const cls = "h-4 w-4 text-[#e8b04a]";
  switch (iconName) {
    case "box": return <Box className={cls} />;
    case "shield": return <Shield className={cls} />;
    case "calculator": return <Calculator className={cls} />;
    case "cpu": return <Cpu className={cls} />;
    case "layers": return <Layers className={cls} />;
    case "code": return <Code2 className={cls} />;
    case "blocks": return <Blocks className={cls} />;
    case "bot": return <Bot className={cls} />;
    case "activity": return <Activity className={cls} />;
    case "move": return <Move className={cls} />;
    case "printer": return <Printer className={cls} />;
    case "ruler": return <Ruler className={cls} />;
    case "camera": return <Camera className={cls} />;
    case "gamepad": return <Gamepad2 className={cls} />;
    case "file": return <FileText className={cls} />;
  }
}

export function MiniToolsLauncher() {
  const featured = getRegisteredTool("concept-studio");

  return (
    <div
      className="mx-auto max-w-6xl space-y-8 px-4 py-8 sm:px-6 text-[#f3ece0]"
      data-testid="mini-launcher"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <h1 className="font-heading text-3xl font-bold tracking-tight text-[#f3ece0]">
            Engineering Tools
          </h1>
          <p className="max-w-2xl text-sm text-[#a79f8f]">
            Everything you need to plan, size, test, and document your hardware builds in one place.
          </p>
        </div>
        <Link
          href="/workspace"
          data-testid="mini-launcher-back-workspace"
          className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(232,176,74,0.45)] bg-[#0e1014] px-4 py-2 text-xs font-medium text-[#f3ece0] transition-colors hover:border-[#e8b04a] hover:bg-[#1a1d24]"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-[#e8b04a]" />
          Back to Workspace
        </Link>
      </div>

      {featured && (
        <Link
          href={featured.route}
          data-testid="mini-tile-concept-studio"
          className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-[rgba(232,176,74,0.55)] bg-[#0e1014] p-6 transition-colors hover:border-[#e8b04a] hover:bg-[#14171d]"
        >
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-[rgba(232,176,74,0.35)] bg-[#161a22] px-3 py-1 text-[11px] font-medium text-[#e8b04a]">
              <Box className="h-3.5 w-3.5" />
              Featured Studio
            </div>
            <h2 className="font-heading text-2xl font-bold text-[#f3ece0]">{featured.name}</h2>
            <p className="text-sm leading-relaxed text-[#cfc6b5]">
              {featured.description}
            </p>
            <div className="text-xs text-[#a79f8f]">{featured.mobileSupport}</div>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e8b04a] px-5 py-2.5 text-sm font-semibold text-[#0e1014] transition-opacity hover:opacity-90">
            Open Studio <ArrowRight className="h-4 w-4" />
          </span>
        </Link>
      )}

      {MINI_TOOL_GROUPS.map((group) => {
        const tools = getToolsByGroup(group).filter((t) => t.key !== "concept-studio");
        if (tools.length === 0) return null;
        return (
          <section
            key={group}
            className="space-y-3"
            data-testid={`mini-group-${group.toLowerCase().replace(/\s+/g, "-")}`}
          >
            <h2 className="text-xs font-semibold uppercase tracking-wider text-[#e8b04a]">
              {group}
            </h2>
            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {tools.map((tool) => (
                <Link
                  key={tool.key}
                  href={tool.route}
                  data-testid={`mini-tile-${tool.key}`}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-[rgba(232,176,74,0.28)] bg-[#0e1014] p-4 transition-colors hover:border-[#e8b04a] hover:bg-[#14171d]"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2.5 font-semibold text-sm text-[#f3ece0]">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-[rgba(232,176,74,0.35)] bg-[#161a22]">
                          {renderIcon(tool.iconName)}
                        </span>
                        {tool.name}
                      </span>
                      {tool.status === "beta" && (
                        <span className="rounded-full border border-[rgba(232,176,74,0.35)] bg-[#161a22] px-2 py-0.5 text-[10px] font-medium uppercase text-[#e8b04a]">
                          Beta
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-[#cfc6b5]">{tool.description}</p>
                  </div>
                  <div className="flex items-center justify-between border-t border-[rgba(232,176,74,0.16)] pt-2.5 text-[11px] text-[#a79f8f]">
                    <span>{tool.mobileSupport}</span>
                    <span className="text-[#e8b04a] font-medium">Open →</span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
