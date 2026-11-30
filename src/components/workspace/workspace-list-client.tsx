"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FolderKanban, Plus, ArrowRight } from "lucide-react";
import type { Project } from "@/types/domain";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";

export function WorkspaceListClient({ initialProjects }: { initialProjects: Project[] }) {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("robotics");
  const [budgetRupees, setBudgetRupees] = useState("");
  const [creating, setCreating] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/workspace/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          description: description || null,
          category,
          budgetPaise: budgetRupees ? Math.round(Number(budgetRupees) * 100) : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setProjects((prev) => [data.project, ...prev]);
      setShowCreate(false);
      toast("Project created!", { type: "success" });
      router.push(`/workspace/${data.project.id}`);
    } catch (err) {
      toast("Could not create project", {
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-3xl font-bold">Project Workspace</h1>
          <p className="text-sm text-muted">
            Plan BOMs, check electrical compatibility, store wiring/code, and upload private files.
          </p>
        </div>
        <Button onClick={() => setShowCreate((v) => !v)}>
          <Plus className="h-4 w-4" />
          New Project
        </Button>
      </div>

      {showCreate && (
        <Card>
          <CardHeader>
            <CardTitle>Create a New Hardware Project</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
              <Input
                placeholder="Project name (e.g. ESP32 Smart Rover)"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <div className="flex gap-2">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="h-10 flex-1 rounded-xl border border-border bg-surface px-3 text-sm"
                >
                  <option value="robotics">Robotics</option>
                  <option value="iot">IoT</option>
                  <option value="drone">Drone</option>
                  <option value="embedded">Embedded</option>
                  <option value="automation">Home Automation</option>
                </select>
                <Input
                  type="number"
                  placeholder="Budget (INR)"
                  value={budgetRupees}
                  onChange={(e) => setBudgetRupees(e.target.value)}
                  className="w-36"
                />
              </div>
              <Textarea
                placeholder="Short description of what you are building..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="sm:col-span-2"
              />
              <div className="sm:col-span-2 flex gap-2">
                <Button type="submit" disabled={creating}>
                  {creating ? "Creating..." : "Create Project"}
                </Button>
                <Button type="button" variant="ghost" onClick={() => setShowCreate(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {projects.length === 0 ? (
        <div className="rounded-2xl border border-border bg-surface p-12 text-center space-y-3">
          <FolderKanban className="mx-auto h-10 w-10 text-muted/50" />
          <p className="font-heading text-lg font-semibold">No projects yet</p>
          <p className="text-sm text-muted">
            Start a blank project or customize any{" "}
            <Link href="/kits" className="text-primary hover:underline">
              Project Kit
            </Link>{" "}
            and save it here.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((p) => {
            const totalTasks = p.checklist?.length ?? 0;
            const doneTasks = p.checklist?.filter((c) => c.done).length ?? 0;
            const pct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

            return (
              <Card key={p.id} className="flex flex-col justify-between hover:border-primary/50 transition-colors">
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="primary" className="capitalize">
                      {p.status}
                    </Badge>
                    <span className="font-mono text-xs text-muted">{pct}% done</span>
                  </div>
                  <CardTitle className="mt-2">{p.name}</CardTitle>
                  <CardDescription className="line-clamp-2">
                    {p.description || "No description"}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                    <div className="h-full bg-primary transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <Link href={`/workspace/${p.id}`} className="block">
                    <Button variant="outline" size="sm" className="w-full">
                      Open Workbench
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
