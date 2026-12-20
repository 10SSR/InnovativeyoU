import Link from "next/link";
import type { Metadata } from "next";
import { Printer, PenTool, Cpu, CircuitBoard, ArrowRight, FileCheck2 } from "lucide-react";
import { FEATURES } from "@/lib/flags";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Custom Projects — InnovativeyoU",
  description:
    "Request 3D printing, custom mechanical designs, custom electronics builds, and PCBs.",
};

export default function CustomProjectsHubPage() {
  const options = [
    {
      type: "3d-print",
      title: "3D Printing",
      description:
        "Upload an STL, 3MF, STEP, or OBJ file, or describe the part you need printed.",
      icon: Printer,
      enabled: FEATURES.print3d || FEATURES.customProjects,
    },
    {
      type: "custom-design",
      title: "Custom Design",
      description:
        "Enclosures, brackets, mounts, laser-cut plates, or mechanical drawings.",
      icon: PenTool,
      enabled: FEATURES.customProjects,
    },
    {
      type: "custom-build",
      title: "Custom Project Build",
      description:
        "Describe your robot, IoT device, or prototype goal; our team replies with a plan and quote.",
      icon: Cpu,
      enabled: FEATURES.customProjects,
    },
    {
      type: "custom-pcb",
      title: "Custom PCB",
      description: "Upload Gerber ZIP files or describe your circuit board requirements.",
      icon: CircuitBoard,
      enabled: FEATURES.customPcb,
    },
  ].filter((o) => o.enabled);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-2 max-w-2xl">
          <h1 className="font-heading text-3xl font-bold text-text">Custom Projects</h1>
          <p className="text-sm text-muted">
            From 3D-printed enclosures and mounting brackets to full custom builds. Submit your
            files or brief and receive an honest engineering quote after review.
          </p>
        </div>
        <Link href="/account/custom">
          <Button variant="outline" size="sm" data-testid="custom-view-requests">
            <FileCheck2 className="h-4 w-4" />
            My Custom Requests
          </Button>
        </Link>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {options.map((opt) => {
          const Icon = opt.icon;
          return (
            <Card key={opt.type} className="flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
                    <Icon className="h-5 w-5" />
                  </div>
                  <CardTitle>{opt.title}</CardTitle>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-muted">{opt.description}</p>
                <Link href={`/custom/new?type=${opt.type}`}>
                  <Button variant="primary" size="sm" data-testid={`custom-start-${opt.type}`}>
                    Start Request
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
