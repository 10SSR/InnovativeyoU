import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

const outDir = path.resolve("public/samples/pcb");
fs.mkdirSync(outDir, { recursive: true });

const zip = new JSZip();
const fmt = (mm) => String(Math.round(mm * 1_000_000));

// Real RS-274X/X2 Gerber: Edge.Cuts (30 x 20 mm)
zip.file(
  "led-breakout-Edge_Cuts.gm1",
  [
    "%TF.GenerationSoftware,InnovativeyoU,PCB Studio Sample,1.0*%",
    "%TF.FileFunction,Profile,NP*%",
    "%TF.FilePolarity,Positive*%",
    "%FSLAX46Y46*%",
    "%MOMM*%",
    "%LPD*%",
    "%ADD10C,0.1000*%",
    "D10*",
    `X${fmt(0)}Y${fmt(0)}D02*`,
    `X${fmt(30)}Y${fmt(0)}D01*`,
    `X${fmt(30)}Y${fmt(20)}D01*`,
    `X${fmt(0)}Y${fmt(20)}D01*`,
    `X${fmt(0)}Y${fmt(0)}D01*`,
    "M02*",
  ].join("\n") + "\n"
);

// Top Copper (F.Cu) with X2 net attributes
zip.file(
  "led-breakout-F_Cu.gtl",
  [
    "%TF.GenerationSoftware,InnovativeyoU,PCB Studio Sample,1.0*%",
    "%TF.FileFunction,Copper,L1,Top*%",
    "%TF.FilePolarity,Positive*%",
    "%FSLAX46Y46*%",
    "%MOMM*%",
    "%LPD*%",
    "%ADD10C,0.4000*%",
    "%ADD11C,1.7000*%",
    "%ADD12R,0.9500X1.3500*%",
    "%ADD13C,0.8000*%",
    "%ADD14R,1.7000X1.7000*%",
    "%TO.N,VCC*%",
    "D14*",
    `X${fmt(6)}Y${fmt(8.73)}D03*`,
    "D12*",
    `X${fmt(14.05)}Y${fmt(8.73)}D03*`,
    "D10*",
    `X${fmt(6)}Y${fmt(8.73)}D02*`,
    `X${fmt(14.05)}Y${fmt(8.73)}D01*`,
    "%TO.N,LED_A*%",
    "D12*",
    `X${fmt(15.95)}Y${fmt(8.73)}D03*`,
    `X${fmt(23)}Y${fmt(8.73)}D03*`,
    "D10*",
    `X${fmt(15.95)}Y${fmt(8.73)}D02*`,
    `X${fmt(23)}Y${fmt(8.73)}D01*`,
    "%TO.N,GND*%",
    "D11*",
    `X${fmt(6)}Y${fmt(11.27)}D03*`,
    "D12*",
    `X${fmt(25)}Y${fmt(8.73)}D03*`,
    "D13*",
    `X${fmt(25)}Y${fmt(11.27)}D03*`,
    "D10*",
    `X${fmt(25)}Y${fmt(8.73)}D02*`,
    `X${fmt(25)}Y${fmt(11.27)}D01*`,
    "M02*",
  ].join("\n") + "\n"
);

// Bottom Copper (B.Cu)
zip.file(
  "led-breakout-B_Cu.gbl",
  [
    "%TF.GenerationSoftware,InnovativeyoU,PCB Studio Sample,1.0*%",
    "%TF.FileFunction,Copper,L2,Bot*%",
    "%TF.FilePolarity,Positive*%",
    "%FSLAX46Y46*%",
    "%MOMM*%",
    "%LPD*%",
    "%ADD10C,0.4000*%",
    "%ADD11C,1.7000*%",
    "%ADD13C,0.8000*%",
    "%ADD14R,1.7000X1.7000*%",
    "%TO.N,VCC*%",
    "D14*",
    `X${fmt(6)}Y${fmt(8.73)}D03*`,
    "%TO.N,GND*%",
    "D11*",
    `X${fmt(6)}Y${fmt(11.27)}D03*`,
    "D13*",
    `X${fmt(25)}Y${fmt(11.27)}D03*`,
    "D10*",
    `X${fmt(25)}Y${fmt(11.27)}D02*`,
    `X${fmt(6)}Y${fmt(11.27)}D01*`,
    "M02*",
  ].join("\n") + "\n"
);

// Top Solder Mask (F.Mask)
zip.file(
  "led-breakout-F_Mask.gts",
  [
    "%TF.GenerationSoftware,InnovativeyoU,PCB Studio Sample,1.0*%",
    "%TF.FileFunction,Soldermask,Top*%",
    "%TF.FilePolarity,Negative*%",
    "%FSLAX46Y46*%",
    "%MOMM*%",
    "%LPD*%",
    "%ADD10R,1.8000X1.8000*%",
    "%ADD11C,1.8000*%",
    "%ADD12R,1.0500X1.4500*%",
    "D10*",
    `X${fmt(6)}Y${fmt(8.73)}D03*`,
    "D11*",
    `X${fmt(6)}Y${fmt(11.27)}D03*`,
    "D12*",
    `X${fmt(14.05)}Y${fmt(8.73)}D03*`,
    `X${fmt(15.95)}Y${fmt(8.73)}D03*`,
    `X${fmt(23)}Y${fmt(8.73)}D03*`,
    `X${fmt(25)}Y${fmt(8.73)}D03*`,
    "M02*",
  ].join("\n") + "\n"
);

// Top Silkscreen (F.SilkS)
zip.file(
  "led-breakout-F_SilkS.gto",
  [
    "%TF.GenerationSoftware,InnovativeyoU,PCB Studio Sample,1.0*%",
    "%TF.FileFunction,Legend,Top*%",
    "%TF.FilePolarity,Positive*%",
    "%FSLAX46Y46*%",
    "%MOMM*%",
    "%LPD*%",
    "%ADD10C,0.1200*%",
    "D10*",
    `X${fmt(4.5)}Y${fmt(7)}D02*`,
    `X${fmt(7.5)}Y${fmt(7)}D01*`,
    `X${fmt(7.5)}Y${fmt(13)}D01*`,
    `X${fmt(4.5)}Y${fmt(13)}D01*`,
    `X${fmt(4.5)}Y${fmt(7)}D01*`,
    "M02*",
  ].join("\n") + "\n"
);

// Excellon PTH Drill
zip.file(
  "led-breakout-PTH.drl",
  [
    "M48",
    ";#@! TF.FileFunction,Plated,1,2,PTH",
    "METRIC,TZ",
    "T1C1.000",
    "T2C0.400",
    "%",
    "T1",
    "X6.000Y8.730",
    "X6.000Y11.270",
    "T2",
    "X25.000Y11.270",
    "M30",
  ].join("\n") + "\n"
);

// Excellon NPTH Mounting Holes
zip.file(
  "led-breakout-NPTH.drl",
  [
    "M48",
    ";#@! TF.FileFunction,NonPlated,1,2,NPTH",
    "METRIC,TZ",
    "T1C2.200",
    "%",
    "T1",
    "X2.500Y2.500",
    "X27.500Y2.500",
    "X2.500Y17.500",
    "X27.500Y17.500",
    "M30",
  ].join("\n") + "\n"
);

const buf = await zip.generateAsync({ type: "nodebuffer" });
fs.writeFileSync(path.join(outDir, "led-breakout-sample.zip"), buf);
console.log("Wrote public/samples/pcb/led-breakout-sample.zip (" + buf.length + " bytes)");
