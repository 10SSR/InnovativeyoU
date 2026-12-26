"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { MiniToolFrame } from "./tool-frame";
import {
  detectColorBlob,
  generateOpenCvCode,
  type BlobResult,
  type HsvRange,
} from "@/lib/mini/camera-lab";

export function CameraLabClient() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [range, setRange] = useState<HsvRange>({ hMin: 95, hMax: 130, sMin: 120, vMin: 80 });
  const [blob, setBlob] = useState<BlobResult>({ found: false, cx: 0, cy: 0, areaPx: 0 });
  const code = useMemo(() => generateOpenCvCode(range), [range]);

  const drawSyntheticAndDetect = (r: HsvRange) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#111827";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Synthetic blue target blob for immediate no-camera testing
    ctx.fillStyle = "#2563eb";
    ctx.beginPath();
    ctx.arc(210, 120, 28, 0, Math.PI * 2);
    ctx.fill();
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const detected = detectColorBlob(imgData.data, canvas.width, canvas.height, r);
    setBlob(detected);
    if (detected.found) {
      ctx.strokeStyle = "#22c55e";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(detected.cx, detected.cy, 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  useEffect(() => {
    drawSyntheticAndDetect(range);
  }, [range]);

  const handleUpload = (file: File) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
          setBlob(detectColorBlob(data.data, canvas.width, canvas.height, range));
        }
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <MiniToolFrame
      toolKey="camera-lab"
      title="Camera Lab"
      honestNote="Runs locally on your device. Nothing is uploaded. Results depend on your camera and lighting."
      mobileSupport="Works on phone"
      howItWorks={[
        "Converts canvas pixels to OpenCV-scale HSV (H: 0–180, S/V: 0–255) locally in your browser.",
        "Finds the matching colour blob centroid and area, then generates starter Python/OpenCV code.",
      ]}
      whatItCantDo={[
        "Does not upload video to servers or run heavy cloud vision models.",
        "Lighting changes shift HSV thresholds — tune on your actual hardware.",
      ]}
      rightPanel={
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-3 text-xs">
          <div className="font-semibold">HSV Thresholds (OpenCV scale)</div>
          {(["hMin", "hMax", "sMin", "vMin"] as const).map((k) => (
            <label key={k} className="block space-y-1">
              <div className="flex justify-between font-mono"><span>{k}</span><span>{range[k]}</span></div>
              <input type="range" min={0} max={k.startsWith("h") ? 180 : 255} value={range[k]} onChange={(e) => setRange({ ...range, [k]: Number(e.target.value) })} className="w-full" />
            </label>
          ))}
          <label className="block pt-2 border-t border-border">
            <span className="text-muted block mb-1">Test your own image (local only)</span>
            <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])} className="w-full text-[11px]" />
          </label>
          <div className="rounded-xl border border-border bg-background p-2.5 font-mono text-[11px]" data-testid="mini-camera-blob">
            {blob.found ? `Centroid: (${blob.cx}, ${blob.cy}) · Area: ${blob.areaPx} px` : "No blob detected"}
          </div>
        </div>
      }
      bottomPanel={
        <div className="rounded-2xl border border-border bg-surface p-4 space-y-2 text-xs">
          <div className="font-semibold">Starter Python / OpenCV Code (Raspberry Pi / PC)</div>
          <pre className="overflow-x-auto rounded-xl border border-border bg-background p-3 font-mono text-[11px]">
            {code}
          </pre>
        </div>
      }
    >
      <div className="rounded-2xl border border-border bg-surface p-4 flex flex-col items-center gap-2">
        <canvas ref={canvasRef} width={420} height={240} className="w-full max-w-[520px] h-auto rounded-xl border border-border" />
        <p className="text-[11px] text-muted">Showing synthetic blue test target (upload an image to test locally).</p>
      </div>
    </MiniToolFrame>
  );
}
