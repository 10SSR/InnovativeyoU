export const SANDBOX_IFRAME_ATTRS = "allow-scripts";

export const SANDBOX_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none'";

/**
 * Generates a self-contained HTML srcdoc for the hidden Checker / sandboxed runner iframe.
 * - No CDN calls
 * - No allow-same-origin
 * - Strict CSP
 * - Communicates only via postMessage with a per-run random token
 */
export function buildSandboxSrcdoc(opts: {
  runToken: string;
  parsedSceneJson: string;
  backgroundHex?: string;
}): string {
  const safeToken = JSON.stringify(opts.runToken);
  const safeBg = JSON.stringify(opts.backgroundHex ?? "#0b0e14");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}" />
<style>
  html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: ${opts.backgroundHex ?? "#0b0e14"}; }
  canvas { display: block; width: 100%; height: 100%; }
</style>
</head>
<body>
<canvas id="c" width="480" height="320"></canvas>
<script>
(function() {
  var TOKEN = ${safeToken};
  var BG = ${safeBg};
  var exceptions = [];
  window.addEventListener("error", function(e) { exceptions.push(String(e.message || e)); });
  window.addEventListener("unhandledrejection", function(e) { exceptions.push(String(e.reason || e)); });

  var canvas = document.getElementById("c");
  var ctx = canvas.getContext("2d");
  var startedAt = Date.now();
  var scene = ${opts.parsedSceneJson};

  function projectIso(x, y, z, view) {
    if (view === "front") return [x, -y];
    if (view === "top") return [x, z];
    return [(x - z) * 0.866, (x + z) * 0.5 - y];
  }

  function renderView(view) {
    var w = canvas.width, h = canvas.height;
    ctx.fillStyle = BG;
    ctx.fillRect(0, 0, w, h);
    var parts = scene.parts || [];
    if (parts.length === 0) return;

    var minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      var pt = projectIso(p.position[0], p.position[1], p.position[2], view);
      var hw = Math.max(p.size[0], p.size[2]) * 0.6;
      var hh = Math.max(p.size[1], p.size[2]) * 0.6;
      minX = Math.min(minX, pt[0] - hw);
      maxX = Math.max(maxX, pt[0] + hw);
      minY = Math.min(minY, pt[1] - hh);
      maxY = Math.max(maxY, pt[1] + hh);
    }
    var span = Math.max(maxX - minX, maxY - minY, 40);
    var scale = Math.min((w - 60) / span, (h - 60) / span);
    var cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;

    for (var j = 0; j < parts.length; j++) {
      var part = parts[j];
      var proj = projectIso(part.position[0], part.position[1], part.position[2], view);
      var sx = w / 2 + (proj[0] - cx) * scale;
      var sy = h / 2 + (proj[1] - cy) * scale;
      var pw = Math.max(4, (view === "top" ? part.size[0] : part.size[0]) * scale);
      var ph = Math.max(4, (view === "top" ? part.size[2] : part.size[1]) * scale);
      ctx.fillStyle = "rgba(96,165,250,0.35)";
      ctx.strokeStyle = "#e2e8f0";
      ctx.lineWidth = 1.2;
      ctx.fillRect(sx - pw / 2, sy - ph / 2, pw, ph);
      ctx.strokeRect(sx - pw / 2, sy - ph / 2, pw, ph);
    }
    return canvas.toDataURL("image/png");
  }

  try {
    var front = renderView("front");
    var top = renderView("top");
    var iso = renderView("iso");
    var duration = Date.now() - startedAt;
    parent.postMessage({
      type: "STUDIO_CHECKER_RESULT",
      token: TOKEN,
      payload: {
        exceptions: exceptions,
        buildDurationMs: duration,
        framesRendered: 3,
        screenshots: { front: front, top: top, iso: iso }
      }
    }, "*");
  } catch (err) {
    parent.postMessage({
      type: "STUDIO_CHECKER_RESULT",
      token: TOKEN,
      payload: {
        exceptions: [String(err && err.message ? err.message : err)],
        buildDurationMs: Date.now() - startedAt,
        framesRendered: 0,
        screenshots: null
      }
    }, "*");
  }
})();
</script>
</body>
</html>`;
}
