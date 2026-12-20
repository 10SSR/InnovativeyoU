"use client";

import { useState } from "react";
import Link from "next/link";
import { Upload, CheckCircle2, AlertTriangle, Info, Box } from "lucide-react";
import type { CustomOptionItem, CustomRateCard, CustomRequestType } from "@/lib/custom/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/components/ui/toast";

interface StlPreviewInfo {
  fileName: string;
  volumeCm3: number;
  dimensionsMm: { x: number; y: number; z: number };
  triangleCount: number;
}

function parseClientStl(bytes: Uint8Array, fileName: string): StlPreviewInfo | null {
  if (bytes.byteLength < 84) return null;
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let signedVolMm3 = 0;
  let tris = 0;

  const addTri = (
    x1: number, y1: number, z1: number,
    x2: number, y2: number, z2: number,
    x3: number, y3: number, z3: number
  ) => {
    minX = Math.min(minX, x1, x2, x3);
    minY = Math.min(minY, y1, y2, y3);
    minZ = Math.min(minZ, z1, z2, z3);
    maxX = Math.max(maxX, x1, x2, x3);
    maxY = Math.max(maxY, y1, y2, y3);
    maxZ = Math.max(maxZ, z1, z2, z3);
    signedVolMm3 +=
      (x1 * (y2 * z3 - y3 * z2) -
        y1 * (x2 * z3 - x3 * z2) +
        z1 * (x2 * y3 - x3 * y2)) /
      6;
    tris++;
  };

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint32(80, true);
  if (bytes.byteLength === 84 + count * 50 && count > 0) {
    let offset = 84;
    for (let i = 0; i < count; i++) {
      addTri(
        view.getFloat32(offset + 12, true),
        view.getFloat32(offset + 16, true),
        view.getFloat32(offset + 20, true),
        view.getFloat32(offset + 24, true),
        view.getFloat32(offset + 28, true),
        view.getFloat32(offset + 32, true),
        view.getFloat32(offset + 36, true),
        view.getFloat32(offset + 40, true),
        view.getFloat32(offset + 44, true)
      );
      offset += 50;
    }
  } else {
    const text = new TextDecoder().decode(bytes);
    const re = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
    const coords: number[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      coords.push(Number(m[1]), Number(m[2]), Number(m[3]));
      if (coords.length === 9) {
        addTri(
          coords[0]!, coords[1]!, coords[2]!,
          coords[3]!, coords[4]!, coords[5]!,
          coords[6]!, coords[7]!, coords[8]!
        );
        coords.length = 0;
      }
    }
  }

  if (tris === 0 || !Number.isFinite(minX)) return null;
  return {
    fileName,
    volumeCm3: Math.round((Math.abs(signedVolMm3) / 1000) * 100) / 100,
    dimensionsMm: {
      x: Math.round((maxX - minX) * 100) / 100,
      y: Math.round((maxY - minY) * 100) / 100,
      z: Math.round((maxZ - minZ) * 100) / 100,
    },
    triangleCount: tris,
  };
}

export function CustomRequestForm({
  initialType,
  initialDescription,
  isSignedIn,
  userEmail,
  options,
  rateCard,
  maxFileMb,
  maxFiles,
  pcbEnabled,
}: {
  initialType: CustomRequestType;
  initialDescription: string;
  isSignedIn: boolean;
  userEmail: string | null;
  options: CustomOptionItem[];
  rateCard: CustomRateCard | null;
  maxFileMb: number;
  maxFiles: number;
  pcbEnabled: boolean;
}) {
  const [type, setType] = useState<CustomRequestType>(initialType);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState(initialDescription);
  const [quantity, setQuantity] = useState(1);
  const [neededBy, setNeededBy] = useState("");
  const [budgetInr, setBudgetInr] = useState("");
  const [contactPreference, setContactPreference] = useState<"email" | "phone" | "in_app">("email");
  const [contactValue, setContactValue] = useState(userEmail ?? "");
  const [materialChoice, setMaterialChoice] = useState("");
  const [colourChoice, setColourChoice] = useState("");
  const [finishChoice, setFinishChoice] = useState("");
  const [rightsAccepted, setRightsAccepted] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [stlPreviews, setStlPreviews] = useState<StlPreviewInfo[]>([]);
  const [nonPreviewableFiles, setNonPreviewableFiles] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    id: string;
    status: string;
    needsReview?: boolean;
    message?: string;
    estimatedPriceInr?: number | null;
  } | null>(null);

  const matchingOptions = options.find((o) => o.type === type || o.type === "all");

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    setFiles(selected);
    const previews: StlPreviewInfo[] = [];
    const nonPrev: string[] = [];

    for (const f of selected) {
      if (f.name.toLowerCase().endsWith(".stl")) {
        const buf = new Uint8Array(await f.arrayBuffer());
        const parsed = parseClientStl(buf, f.name);
        if (parsed) previews.push(parsed);
        else nonPrev.push(f.name);
      } else {
        nonPrev.push(f.name);
      }
    }
    setStlPreviews(previews);
    setNonPreviewableFiles(nonPrev);
  };

  const totalVolumeCm3 = stlPreviews.reduce((s, p) => s + p.volumeCm3, 0);
  const liveEstimateInr =
    rateCard && rateCard.perCm3Inr && totalVolumeCm3 > 0
      ? Math.max(
          rateCard.minimumChargeInr ?? 0,
          Math.round(totalVolumeCm3 * rateCard.perCm3Inr * Math.max(1, quantity))
        )
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isSignedIn) {
      setError("Please sign in to submit a custom project request.");
      return;
    }
    if (!rightsAccepted) {
      setError("Please confirm that you own this design or have permission to have it made.");
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.set("type", type);
      fd.set("title", title);
      fd.set("description", description);
      fd.set("quantity", String(quantity));
      if (neededBy) fd.set("neededBy", neededBy);
      if (budgetInr) fd.set("budgetInr", budgetInr);
      fd.set("contactPreference", contactPreference);
      if (contactValue) fd.set("contactValue", contactValue);
      if (materialChoice) fd.set("materialChoice", materialChoice);
      if (colourChoice) fd.set("colourChoice", colourChoice);
      if (finishChoice) fd.set("finishChoice", finishChoice);
      fd.set("rightsAccepted", "true");
      for (const f of files) {
        fd.append("files", f);
      }

      const res = await fetch("/api/custom", { method: "POST", body: fd });
      const data = (await res.json().catch(() => ({}))) as {
        id?: string;
        status?: string;
        needsReview?: boolean;
        message?: string;
        estimatedPriceInr?: number | null;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || "Could not submit request.");
        return;
      }

      setSubmittedResult({
        id: data.id ?? "",
        status: data.status ?? "submitted",
        needsReview: data.needsReview,
        message: data.message,
        estimatedPriceInr: data.estimatedPriceInr,
      });
      toast("Custom request submitted", { type: "success" });
    } catch {
      setError("Network error while submitting request.");
    } finally {
      setSubmitting(false);
    }
  };

  if (submittedResult) {
    return (
      <div
        data-testid="custom-confirmation"
        className="rounded-2xl border border-border bg-surface p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5 text-success">
          <CheckCircle2 className="h-6 w-6" />
          <h2 className="font-heading text-xl font-bold text-text">
            Request Received
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Request ID:</span>
          <code className="rounded bg-surface-2 px-2 py-0.5 font-mono text-xs text-text">
            {submittedResult.id}
          </code>
          <Badge variant={submittedResult.needsReview ? "warning" : "default"}>
            {submittedResult.status}
          </Badge>
        </div>
        <p className="text-sm text-text">{submittedResult.message}</p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/account/custom">
            <Button variant="primary" size="sm">
              Track Request Status
            </Button>
          </Link>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setSubmittedResult(null);
              setTitle("");
              setFiles([]);
              setStlPreviews([]);
            }}
          >
            Submit Another Request
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      data-testid="custom-form"
      className="rounded-2xl border border-border bg-surface p-6 space-y-5"
    >
      {!isSignedIn && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-sm flex flex-wrap items-center justify-between gap-2">
          <span className="text-text">
            Sign in required to submit a custom project request so our team can reach you.
          </span>
          <Link href={`/sign-in?next=${encodeURIComponent(`/custom/new?type=${type}`)}`}>
            <Button type="button" size="sm">
              Sign in
            </Button>
          </Link>
        </div>
      )}

      <div className="rounded-xl border border-border bg-bg p-3.5 text-xs text-muted space-y-1">
        <p className="font-medium text-text flex items-center gap-1.5">
          <Info className="h-4 w-4 text-primary" />
          Acceptable Use &amp; Design Policy
        </p>
        <p>
          We do not manufacture weapons, firearm parts, items intended to cause harm, illegal
          items, or trademarked/copyrighted characters and branded products without proof of rights.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text" htmlFor="custom-type">
            Request Type
          </label>
          <select
            id="custom-type"
            data-testid="custom-type"
            value={type}
            onChange={(e) => setType(e.target.value as CustomRequestType)}
            className="h-10 w-full rounded-xl border border-border bg-bg px-3 text-sm text-text"
          >
            <option value="3d-print">3D Printing</option>
            <option value="custom-design">Custom Design (Enclosure / Bracket / CAD)</option>
            <option value="custom-build">Custom Project Build</option>
            {pcbEnabled && <option value="custom-pcb">Custom PCB</option>}
          </select>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text" htmlFor="custom-quantity">
            Quantity
          </label>
          <Input
            id="custom-quantity"
            data-testid="custom-quantity"
            type="number"
            min={1}
            max={10000}
            required
            value={quantity}
            onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-text" htmlFor="custom-title">
          Project / Part Title
        </label>
        <Input
          id="custom-title"
          data-testid="custom-title"
          required
          minLength={3}
          maxLength={120}
          placeholder="e.g., ESP32 Weather Station Enclosure"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-text" htmlFor="custom-description">
          Description (what it does, where it will be used, dimensions or tolerances)
        </label>
        <textarea
          id="custom-description"
          data-testid="custom-description"
          required
          minLength={10}
          maxLength={4000}
          rows={4}
          placeholder="Describe your requirements, mounting holes, operating environment, etc."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="w-full rounded-xl border border-border bg-bg p-3 text-sm text-text placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text">Material (optional)</label>
          {matchingOptions?.materials?.length ? (
            <select
              value={materialChoice}
              onChange={(e) => setMaterialChoice(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-bg px-3 text-sm text-text"
            >
              <option value="">Select material</option>
              {matchingOptions.materials.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          ) : (
            <Input
              placeholder="e.g., PLA+, PETG, ABS"
              value={materialChoice}
              onChange={(e) => setMaterialChoice(e.target.value)}
            />
          )}
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text">Colour (optional)</label>
          {matchingOptions?.colours?.length ? (
            <select
              value={colourChoice}
              onChange={(e) => setColourChoice(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-bg px-3 text-sm text-text"
            >
              <option value="">Select colour</option>
              {matchingOptions.colours.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          ) : (
            <Input
              placeholder="e.g., Matte Black"
              value={colourChoice}
              onChange={(e) => setColourChoice(e.target.value)}
            />
          )}
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text">Finish (optional)</label>
          {matchingOptions?.finishes?.length ? (
            <select
              value={finishChoice}
              onChange={(e) => setFinishChoice(e.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-bg px-3 text-sm text-text"
            >
              <option value="">Select finish</option>
              {matchingOptions.finishes.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          ) : (
            <Input
              placeholder="e.g., Standard, Smooth"
              value={finishChoice}
              onChange={(e) => setFinishChoice(e.target.value)}
            />
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text">Needed by (optional)</label>
          <Input
            type="date"
            value={neededBy}
            onChange={(e) => setNeededBy(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text">Target Budget in INR (optional)</label>
          <Input
            type="number"
            min={1}
            placeholder="e.g., 1500"
            value={budgetInr}
            onChange={(e) => setBudgetInr(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text">Contact Preference</label>
          <select
            value={contactPreference}
            onChange={(e) => setContactPreference(e.target.value as "email" | "phone" | "in_app")}
            className="h-10 w-full rounded-xl border border-border bg-bg px-3 text-sm text-text"
          >
            <option value="email">Email</option>
            <option value="phone">Phone</option>
            <option value="in_app">In-App Messages</option>
          </select>
        </div>
      </div>

      {contactPreference !== "in_app" && (
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-text">
            {contactPreference === "phone" ? "Phone Number" : "Contact Email"}
          </label>
          <Input
            placeholder={contactPreference === "phone" ? "+91..." : "you@example.com"}
            value={contactValue}
            onChange={(e) => setContactValue(e.target.value)}
          />
        </div>
      )}

      <div className="space-y-2">
        <label className="text-xs font-medium text-text" htmlFor="custom-files">
          Design / Reference Files (optional)
        </label>
        <div className="rounded-xl border border-dashed border-border bg-bg p-4 text-xs space-y-2">
          <div className="flex items-center gap-2 text-muted">
            <Upload className="h-4 w-4" />
            <span>
              Allowed: .stl, .3mf, .step/.stp, .obj, .dxf, .svg, .pdf, .png, .jpg, .zip (Gerber).
              Max {maxFiles} files, {maxFileMb} MB each.
            </span>
          </div>
          <input
            id="custom-files"
            data-testid="custom-files"
            type="file"
            multiple
            accept=".stl,.3mf,.step,.stp,.obj,.dxf,.svg,.pdf,.png,.jpg,.jpeg,.zip"
            onChange={handleFileChange}
            className="block w-full text-xs text-text file:mr-3 file:rounded-lg file:border-0 file:bg-primary/15 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-primary"
          />
          {stlPreviews.length > 0 && (
            <div className="space-y-1 pt-2">
              {stlPreviews.map((s) => (
                <div
                  key={s.fileName}
                  className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-surface px-3 py-2"
                >
                  <Box className="h-4 w-4 text-primary" />
                  <span className="font-medium text-text">{s.fileName}</span>
                  <span className="text-muted">
                    {s.dimensionsMm.x} &times; {s.dimensionsMm.y} &times; {s.dimensionsMm.z} mm
                    &bull; Volume: {s.volumeCm3} cm&sup3; ({s.triangleCount} triangles)
                  </span>
                </div>
              ))}
            </div>
          )}
          {nonPreviewableFiles.length > 0 && (
            <p className="text-muted">
              No 3D preview available for: {nonPreviewableFiles.join(", ")} (still accepted if valid).
            </p>
          )}
        </div>
      </div>

      {/* Honest pricing block */}
      <div className="rounded-xl border border-border bg-surface-2 p-3.5 text-xs space-y-1">
        <p className="font-medium text-text">Pricing &amp; Lead Time</p>
        {liveEstimateInr !== null ? (
          <p className="text-text">
            Estimated cost: <strong>Rs. {liveEstimateInr}</strong>{" "}
            <span className="text-muted">(Estimate, final quote after review)</span>
          </p>
        ) : (
          <p className="text-muted">
            We&apos;ll send you a quote after reviewing your request.
          </p>
        )}
        {rateCard?.leadTimeNote && (
          <p className="text-muted">{rateCard.leadTimeNote}</p>
        )}
      </div>

      <label className="flex items-start gap-2.5 text-xs text-text cursor-pointer">
        <input
          type="checkbox"
          data-testid="custom-rights-checkbox"
          checked={rightsAccepted}
          onChange={(e) => setRightsAccepted(e.target.checked)}
          className="mt-0.5 h-4 w-4 rounded border-border"
          required
        />
        <span>I own this design or have permission to have it made.</span>
      </label>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex justify-end">
        <Button
          type="submit"
          data-testid="custom-submit"
          disabled={submitting || !isSignedIn}
        >
          {submitting ? "Submitting..." : "Submit Custom Request"}
        </Button>
      </div>
    </form>
  );
}
