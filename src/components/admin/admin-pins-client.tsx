"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, AlertTriangle, Plus, Trash2 } from "lucide-react";
import type { PartPinProfile, PinRole } from "@/lib/workspace/rules";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function AdminPinsClient({ initialPins }: { initialPins: PartPinProfile[] }) {
  const [pins, setPins] = useState<PartPinProfile[]>(initialPins);
  const [sku, setSku] = useState("");
  const [partName, setPartName] = useState("");
  const [verified, setVerified] = useState(false);
  const [componentRole, setComponentRole] = useState<PartPinProfile["componentRole"]>("mcu");
  const [logicLevelV, setLogicLevelV] = useState("3.3");
  const [vMin, setVMin] = useState("3.3");
  const [vMax, setVMax] = useState("5");
  const [typMa, setTypMa] = useState("80");
  const [maxMa, setMaxMa] = useState("250");
  const [supplyMa, setSupplyMa] = useState("");
  const [sourceNote, setSourceNote] = useState("");
  const [pinsText, setPinsText] = useState("3V3:power, GND:ground, GPIO2:gpio");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const parsedPins = pinsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((entry) => {
          const [namePart, rolePart] = entry.split(":").map((x) => x.trim());
          return {
            name: namePart || "PIN",
            role: (rolePart as PinRole) || "other",
          };
        });

      const res = await fetch("/api/admin/pins", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sku,
          partName,
          verified,
          componentRole,
          logicLevelV: logicLevelV ? Number(logicLevelV) : null,
          operatingVoltageMinV: vMin ? Number(vMin) : null,
          operatingVoltageMaxV: vMax ? Number(vMax) : null,
          typicalCurrentMa: typMa ? Number(typMa) : null,
          maxCurrentMa: maxMa ? Number(maxMa) : null,
          supplyMaxCurrentMa: supplyMa ? Number(supplyMa) : null,
          sourceNote,
          pins: parsedPins,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save pin profile");

      setPins((prev) => {
        const exists = prev.some((p) => p.sku === data.pinProfile.sku);
        return exists
          ? prev.map((p) => (p.sku === data.pinProfile.sku ? data.pinProfile : p))
          : [data.pinProfile, ...prev];
      });
      setSku("");
      setPartName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (targetSku: string) => {
    const res = await fetch(`/api/admin/pins?sku=${encodeURIComponent(targetSku)}`, {
      method: "DELETE",
    });
    if (res.ok) {
      setPins((prev) => prev.filter((p) => p.sku !== targetSku));
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Link href="/admin" className="text-xs text-primary hover:underline">
            &larr; Back to Admin
          </Link>
          <h1 className="font-heading text-2xl font-bold mt-1">Pin Database (parts_pins)</h1>
          <p className="text-sm text-muted">
            Manage verified pinouts and electrical limits used by Workspace Design Checks.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Add or Update Part Pin Profile</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="grid gap-3 sm:grid-cols-3">
            <Input
              required
              placeholder="SKU (e.g. IYU-001)"
              value={sku}
              onChange={(e) => setSku(e.target.value)}
              data-testid="admin-pin-sku"
            />
            <Input
              required
              placeholder="Part name"
              value={partName}
              onChange={(e) => setPartName(e.target.value)}
              data-testid="admin-pin-name"
            />
            <select
              value={componentRole}
              onChange={(e) => setComponentRole(e.target.value as PartPinProfile["componentRole"])}
              data-testid="admin-pin-role"
              className="h-10 rounded-xl border border-border bg-surface px-3 text-sm"
            >
              <option value="mcu">MCU</option>
              <option value="sensor">Sensor</option>
              <option value="motor">Motor</option>
              <option value="motor_driver">Motor Driver</option>
              <option value="power_supply">Power Supply</option>
              <option value="battery">Battery</option>
              <option value="regulator">Regulator</option>
              <option value="actuator">Actuator</option>
              <option value="comm">Comm</option>
              <option value="other">Other</option>
            </select>

            <Input
              type="number"
              step="0.1"
              placeholder="Logic level (V)"
              value={logicLevelV}
              onChange={(e) => setLogicLevelV(e.target.value)}
              data-testid="admin-pin-logic"
            />
            <Input
              type="number"
              step="0.1"
              placeholder="Min V"
              value={vMin}
              onChange={(e) => setVMin(e.target.value)}
            />
            <Input
              type="number"
              step="0.1"
              placeholder="Max V"
              value={vMax}
              onChange={(e) => setVMax(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Typical mA"
              value={typMa}
              onChange={(e) => setTypMa(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Max mA"
              value={maxMa}
              onChange={(e) => setMaxMa(e.target.value)}
            />
            <Input
              type="number"
              placeholder="Supply max mA (if PSU/battery)"
              value={supplyMa}
              onChange={(e) => setSupplyMa(e.target.value)}
            />

            <Textarea
              className="sm:col-span-3"
              placeholder="Pins (comma-separated NAME:role, e.g. VCC:power, GND:ground, TRIG:gpio)"
              value={pinsText}
              onChange={(e) => setPinsText(e.target.value)}
              data-testid="admin-pin-list"
            />
            <Input
              className="sm:col-span-2"
              placeholder="Datasheet source note"
              value={sourceNote}
              onChange={(e) => setSourceNote(e.target.value)}
              data-testid="admin-pin-source"
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={verified}
                onChange={(e) => setVerified(e.target.checked)}
                data-testid="admin-pin-verified"
              />
              Verified against datasheet
            </label>

            {error && <p className="sm:col-span-3 text-xs text-danger">{error}</p>}
            <div className="sm:col-span-3">
              <Button type="submit" disabled={saving} data-testid="admin-pin-save">
                <Plus className="h-4 w-4" />
                {saving ? "Saving..." : "Save Pin Profile"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <div className="space-y-3">
        {pins.length === 0 ? (
          <p className="text-sm text-muted">No pin profiles stored in parts_pins yet.</p>
        ) : (
          pins.map((p) => (
            <Card key={p.sku}>
              <CardContent className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs text-muted">{p.sku}</span>
                    <span className="font-semibold">{p.partName}</span>
                    <Badge variant={p.verified ? "success" : "warning"}>
                      {p.verified ? (
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="h-3 w-3" /> Verified
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Unverified
                        </span>
                      )}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted mt-1">
                    Role: {p.componentRole} | Logic: {p.logicLevelV ?? "—"}V | Pins: {p.pins.length}
                    {p.sourceNote ? ` | Source: ${p.sourceNote}` : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => handleDelete(p.sku)}
                  data-testid={`admin-pin-del-${p.sku}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
