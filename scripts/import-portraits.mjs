import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function computeFullPortraitDimensions(srcW, srcH) {
  if (!Number.isFinite(srcW) || !Number.isFinite(srcH) || srcW <= 0 || srcH <= 0) {
    throw new Error(`Invalid source dimensions: ${srcW}x${srcH}`);
  }
  const aspect = srcW / srcH;
  if (aspect >= 0.85) {
    return {
      width: Math.round(720 * aspect),
      height: 720,
      layout: 'square',
    };
  }
  return {
    width: 480,
    height: Math.round(480 * (srcH / srcW)),
    layout: 'vertical',
  };
}

export function computeCoverTopCenterSrcRect(srcW, srcH, dstW, dstH) {
  const srcAspect = srcW / srcH;
  const dstAspect = dstW / dstH;
  if (srcAspect >= dstAspect) {
    const sh = srcH;
    const sw = Math.round(srcH * dstAspect);
    const sx = Math.round((srcW - sw) / 2);
    return { sx, sy: 0, sw, sh };
  }
  const sw = srcW;
  const sh = Math.round(srcW / dstAspect);
  return { sx: 0, sy: 0, sw, sh };
}

export function computeAutoHeadshotCrop({ data, width, height }) {
  const isSquare = width / height >= 0.85;
  const xMin = isSquare ? Math.floor(width * 0.22) : 0;
  const xMax = isSquare ? Math.ceil(width * 0.78) : width;
  const yMax = Math.floor(height * 0.65);

  let sumX = 0;
  let sumWeight = 0;
  let topY = yMax;
  let bottomY = 0;

  for (let y = 0; y < yMax; y++) {
    for (let x = xMin; x < xMax; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3];
      if (a < 32) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = (r * 0.299 + g * 0.587 + b * 0.114);
      if (lum < 14 && a === 255) continue; // near-black matte

      const isWarmSkin = r > g && g > b && r - b >= 28 && y < height * 0.48;
      const weight = isWarmSkin ? 4 : 1;
      sumX += x * weight;
      sumWeight += weight;
      if (y < topY) topY = y;
      if (y > bottomY) bottomY = y;
    }
  }

  const centerX = sumWeight > 0 ? sumX / sumWeight : width / 2;
  const targetH = isSquare
    ? clamp(Math.round(height * 0.48), Math.round(height * 0.36), Math.round(height * 0.58))
    : clamp(Math.round(width * 0.85 * 1.25), Math.round(height * 0.38), height);
  const targetW = Math.round(targetH / 1.25);

  const rawX = Math.round(centerX - targetW / 2);
  const rawY = sumWeight > 0 ? Math.max(0, Math.round(topY - targetH * 0.12)) : 0;

  return {
    x: clamp(rawX, 0, Math.max(0, width - targetW)),
    y: clamp(rawY, 0, Math.max(0, height - targetH)),
    w: targetW,
    h: targetH,
  };
}

function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i][0];
    const yi = pts[i][1];
    const xj = pts[j][0];
    const yj = pts[j][1];
    const intersect = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq <= 1e-12) return Math.hypot(px - ax, py - ay);
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / lenSq, 0, 1);
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function applyOverhangMask({ data, width, height }, mask = {}) {
  const out = new Uint8ClampedArray(data);
  const maxYNorm = typeof mask.maxY === 'number' ? mask.maxY : 1;
  const featherPx = typeof mask.featherPx === 'number' ? mask.featherPx : 0;
  const edgeFeather = mask.edgeFeather ?? {};
  const leftPx = edgeFeather.leftPx ?? 0;
  const rightPx = edgeFeather.rightPx ?? 0;
  const topPx = edgeFeather.topPx ?? 0;
  const keepRects = Array.isArray(mask.keepRects) ? mask.keepRects : [];
  const excludeRects = Array.isArray(mask.excludeRects) ? mask.excludeRects : [];
  const excludePolys = Array.isArray(mask.excludePolys)
    ? mask.excludePolys.map((poly) => ({
        pts: (poly.points ?? []).map(([nx, ny]) => [nx * width, ny * height]),
        edgeFeathers: poly.edgeFeathers ?? [],
      }))
    : [];

  const maxYCut = maxYNorm * height;

  for (let y = 0; y < height; y++) {
    let baseFactor = 1;
    if (maxYNorm < 1) {
      if (y >= maxYCut) {
        baseFactor = 0;
      } else if (featherPx > 0 && y > maxYCut - featherPx) {
        baseFactor = clamp((maxYCut - y) / featherPx, 0, 1);
      }
    }

    for (let x = 0; x < width; x++) {
      let factor = baseFactor;

      if (keepRects.length > 0 && factor < 1) {
        for (const kr of keepRects) {
          const rx0 = kr.x * width;
          const ry0 = kr.y * height;
          const rx1 = (kr.x + kr.w) * width;
          const ry1 = (kr.y + kr.h) * height;
          if (x >= rx0 && x <= rx1 && y >= ry0 && y <= ry1) {
            let kf = 1;
            if (kr.featherBottomPx > 0 && y > ry1 - kr.featherBottomPx) {
              kf = Math.min(kf, clamp((ry1 - y) / kr.featherBottomPx, 0, 1));
            }
            if (kr.featherTopPx > 0 && y < ry0 + kr.featherTopPx) {
              kf = Math.min(kf, clamp((y - ry0) / kr.featherTopPx, 0, 1));
            }
            if (kr.featherLeftPx > 0 && x < rx0 + kr.featherLeftPx) {
              kf = Math.min(kf, clamp((x - rx0) / kr.featherLeftPx, 0, 1));
            }
            if (kr.featherRightPx > 0 && x > rx1 - kr.featherRightPx) {
              kf = Math.min(kf, clamp((rx1 - x) / kr.featherRightPx, 0, 1));
            }
            factor = Math.max(factor, kf);
          }
        }
      }

      if (factor > 0) {
        for (const er of excludeRects) {
          const rx0 = er.x * width;
          const ry0 = er.y * height;
          const rx1 = (er.x + er.w) * width;
          const ry1 = (er.y + er.h) * height;
          if (x >= rx0 && x <= rx1 && y >= ry0 && y <= ry1) {
            const wt = er.featherTopPx > 0 ? clamp((y - ry0) / er.featherTopPx, 0, 1) : 1;
            const wb = er.featherBottomPx > 0 ? clamp((ry1 - y) / er.featherBottomPx, 0, 1) : 1;
            const wl = er.featherLeftPx > 0 ? clamp((x - rx0) / er.featherLeftPx, 0, 1) : 1;
            const wr = er.featherRightPx > 0 ? clamp((rx1 - x) / er.featherRightPx, 0, 1) : 1;
            const exStr = Math.min(wt, wb, wl, wr);
            factor = Math.min(factor, 1 - exStr);
          }
        }
      }

      if (factor > 0 && excludePolys.length > 0) {
        for (const ep of excludePolys) {
          if (ep.pts.length >= 3 && pointInPoly(x, y, ep.pts)) {
            let exStr = 1;
            for (let k = 0; k < ep.pts.length; k++) {
              const fPx = ep.edgeFeathers[k] ?? 0;
              if (fPx > 0) {
                const a = ep.pts[k];
                const b = ep.pts[(k + 1) % ep.pts.length];
                const d = distToSegment(x, y, a[0], a[1], b[0], b[1]);
                exStr = Math.min(exStr, clamp(d / fPx, 0, 1));
              }
            }
            factor = Math.min(factor, 1 - exStr);
          }
        }
      }

      if (factor > 0) {
        if (leftPx > 0 && x < leftPx) {
          factor = Math.min(factor, clamp(x / leftPx, 0, 1));
        }
        if (rightPx > 0 && width - 1 - x < rightPx) {
          factor = Math.min(factor, clamp((width - 1 - x) / rightPx, 0, 1));
        }
        if (topPx > 0 && y < topPx) {
          factor = Math.min(factor, clamp(y / topPx, 0, 1));
        }
      }

      const idx = (y * width + x) * 4 + 3;
      out[idx] = Math.round(out[idx] * factor);
    }
  }

  return { data: out, width, height };
}

function isProtectedTone(r, g, b, dominantHue) {
  // Warm skin tone protection
  if (r > g && g >= b - 5 && r - b >= 30 && r >= 120) {
    return true;
  }
  // Opposing hue protection (e.g., red headband/gear when aura is cool blue/cyan)
  const maxC = Math.max(r, g, b);
  const minC = Math.min(r, g, b);
  if (maxC - minC >= 40) {
    if (dominantHue === 'cool' && r > g + 40 && r > b + 40) return true;
    if (dominantHue === 'warm' && b > r + 40 && b >= g) return true;
  }
  return false;
}

export function taperSquareEdgeEffects({ data, width, height }, config = true) {
  const out = new Uint8ClampedArray(data);
  if (config === false) {
    return { data: out, width, height, taperedEdges: [] };
  }

  const legGuardY = Math.floor(height * 0.85);
  const taperPx = Math.max(12, Math.round(width * 0.14));

  const scanEdge = (edge) => {
    let coolCount = 0;
    let warmCount = 0;
    let energyRows = 0;
    const limit = edge === 'top' ? width : legGuardY;

    for (let i = 0; i < limit; i++) {
      const x = edge === 'left' ? 0 : edge === 'right' ? width - 1 : i;
      const y = edge === 'top' ? 0 : i;
      const idx = (y * width + x) * 4;
      const a = out[idx + 3];
      if (a < 32) continue;
      const r = out[idx];
      const g = out[idx + 1];
      const b = out[idx + 2];
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      if (sat >= 28) {
        energyRows++;
        if (b > r + 20) coolCount++;
        else if (r > b + 20) warmCount++;
      }
    }

    const dominantHue = coolCount >= warmCount ? 'cool' : 'warm';
    const coverage = energyRows / Math.max(1, limit);
    return { edge, coverage, dominantHue };
  };

  const taperedEdges = [];
  for (const edge of ['left', 'right', 'top']) {
    const info = scanEdge(edge);
    if (info.coverage < 0.18) continue;

    taperedEdges.push({ edge, coverage: info.coverage });
    for (let y = 0; y < legGuardY; y++) {
      for (let x = 0; x < width; x++) {
        const dist =
          edge === 'left'
            ? x
            : edge === 'right'
            ? width - 1 - x
            : y;
        if (dist >= taperPx) continue;
        const idx = (y * width + x) * 4;
        const a = out[idx + 3];
        if (a === 0) continue;
        const r = out[idx];
        const g = out[idx + 1];
        const b = out[idx + 2];
        if (isProtectedTone(r, g, b, info.dominantHue)) continue;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (sat < 18 && Math.max(r, g, b) < 210) continue;
        const factor = clamp(dist / taperPx, 0, 1);
        out[idx + 3] = Math.round(a * factor);
      }
    }
  }

  return { data: out, width, height, taperedEdges };
}

export function analyzePortraitQuality(rawBuf, matBuf, backdropMode = 'black-matte', layout = 'square') {
  const errors = [];
  const warnings = [];
  const { width: w, height: h, data: matData } = matBuf;
  const rawData = rawBuf.data;

  if (layout === 'square' && backdropMode !== 'black-matte') {
    errors.push({
      code: 'non-black-backdrop',
      message: `1:1 square portrait requires black-matte backdrop (got ${backdropMode})`,
    });
  }

  // Edge clip checks along left/right (upper 85%) and top border
  const sideMaxY = Math.round(h * 0.85);
  let leftTouch = 0;
  let rightTouch = 0;
  for (let y = 0; y < sideMaxY; y++) {
    if (matData[(y * w + 0) * 4 + 3] >= 128) leftTouch++;
    if (matData[(y * w + (w - 1)) * 4 + 3] >= 128) rightTouch++;
  }
  let topTouch = 0;
  for (let x = 0; x < w; x++) {
    if (matData[(0 * w + x) * 4 + 3] >= 128) topTouch++;
  }

  for (const [side, ratio] of [
    ['left', leftTouch / Math.max(1, sideMaxY)],
    ['right', rightTouch / Math.max(1, sideMaxY)],
    ['top', topTouch / Math.max(1, w)],
  ]) {
    if (ratio >= 0.26) {
      errors.push({
        code: `edge-clip-${side}`,
        message: `Severe ${side} edge clipping (${(ratio * 100).toFixed(1)}%)`,
      });
    } else if (ratio >= 0.03) {
      warnings.push({
        code: `edge-clip-${side}`,
        message: `Moderate ${side} aura/edge touch (${(ratio * 100).toFixed(1)}%)`,
      });
    }
  }

  // Baked grey guide bar check in outer wings (e.g., #141414 bars outside subject mask)
  const wingLeftEnd = Math.floor(w * 0.16);
  const wingRightStart = Math.ceil(w * 0.84);
  let barCols = 0;
  for (let x = 0; x < w; x++) {
    if (x >= wingLeftEnd && x < wingRightStart) continue;
    let barRows = 0;
    for (let y = 0; y < h; y++) {
      const idx = (y * w + x) * 4;
      if (matData[idx + 3] >= 128) continue; // ignore foreground subject pixels
      const r = rawData[idx];
      const g = rawData[idx + 1];
      const b = rawData[idx + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      if (maxC >= 14 && maxC <= 45 && maxC - minC <= 4) {
        barRows++;
      }
    }
    if (barRows >= h * 0.55) barCols++;
  }
  if (barCols >= 2) {
    errors.push({
      code: 'baked-guide-bars',
      message: `Detected baked dark-grey vertical guide bar across ${barCols} wing columns`,
    });
  }

  // Heavy comic ink check: dark valleys inside bright opaque subject interiors
  let subjectPx = 0;
  let inkPx = 0;
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = (y * w + x) * 4;
      if (matData[idx + 3] < 200) continue;
      subjectPx++;
      const lum = (matData[idx] * 0.299 + matData[idx + 1] * 0.587 + matData[idx + 2] * 0.114);
      if (lum > 35) continue;

      // Check neighboring brightness within +/- 4px horizontally/vertically
      let brightNeighbors = 0;
      for (const ox of [-3, 3]) {
        const nx = clamp(x + ox, 0, w - 1);
        const ni = (y * w + nx) * 4;
        if (matData[ni + 3] >= 200) {
          const nLum = matData[ni] * 0.299 + matData[ni + 1] * 0.587 + matData[ni + 2] * 0.114;
          if (nLum >= 120) brightNeighbors++;
        }
      }
      if (brightNeighbors >= 1) inkPx++;
    }
  }
  const inkRatio = inkPx / Math.max(1, subjectPx);
  if (inkRatio >= 0.04) {
    warnings.push({
      code: 'heavy-comic-ink',
      message: `Interior heavy comic ink lines (${(inkRatio * 100).toFixed(1)}%)`,
    });
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
    metrics: {
      leftClipPct: leftTouch / Math.max(1, sideMaxY),
      rightClipPct: rightTouch / Math.max(1, sideMaxY),
      topClipPct: topTouch / Math.max(1, w),
      barCols,
      inkRatio,
    },
  };
}

// ============================================================
// OVER-THE-TOP ACTION ENERGY STANDARD & AUTOMATED GATE
// Calibrated empirically across all 54 approved 1:1 portraits
// (min spanW=89.4%, min wingFg=10.8%, min vivid=5.8%, min rim=21.9%).
// ============================================================

export const ACTION_ENERGY_SPEC = Object.freeze({
  styleAnchor: 'Strict semi-realistic painterly realism (Ryu / Cammy benchmark) on pure #000000 black-matte — zero flat anime cel-shading, zero caricature drift, zero generic wrist rings.',
  hallmarks: Object.freeze([
    {
      id: 'foreshortening_dutch_tilt',
      label: 'Extreme 35mm Foreshortening & 5–15° Dutch Camera Tilt',
      requirement: 'Punch, kick, weapon, or focal limb lunges forcefully toward the lens with dynamic diagonal energy — never a stiff passport bust or neutral standing pose.',
    },
    {
      id: 'wind_whipped_motion',
      label: 'Wind-Whipped Hair, Ribbons & Cloth',
      requirement: 'Hair locks, headbands, scarves, sashes, sleeves, or cloaks whip violently in a coherent motion arc.',
    },
    {
      id: 'explosive_vfx_and_rim_light',
      label: 'Explosive Impact VFX, Kinetic Streaks & Electric Rim Light',
      requirement: 'Lore-accurate sparks, shockwaves, elemental surges, and high-chroma chiaroscuro rim lighting separate dark edges (>= RGB 20–24) from #000000.',
    },
    {
      id: 'theatrical_fighting_expression',
      label: 'Big Theatrical Fighting Expression (Temperament-Matched)',
      requirement: 'Intense kiai shout, fierce grin, predatory focus, or icy battle glare with unique brow geometry — never a blank, polite, or catalog face.',
    },
    {
      id: 'heroic_exaggerated_proportions',
      label: 'Exaggerated 90s-Arcade Heroic Proportions & Wing Breakout',
      requirement: 'Core head/torso centered in inner 2:3 band (16.7%–83.3% X) while limbs, weapons, hair, or VFX surge boldly into the outer left/right pop-out wings (2–4% clean T/L/R #000000 margins; bottom-only leg exit).',
    },
  ]),
  thresholds: Object.freeze({
    minSpanWError: 0.76,
    minSpanWWarn: 0.84,
    minWingFgError: 0.04,
    minWingFgWarn: 0.08,
    minVividWarn: 0.03,
    minRimWarn: 0.15,
  }),
});

export function analyzeActionEnergy(matBuf) {
  const { data, width: w, height: h } = matBuf;
  const wingLeftEnd = Math.floor(w * 0.17);
  const wingRightStart = Math.ceil(w * 0.83);
  const bodyMaxY = Math.floor(h * 0.85);

  let fgPx = 0;
  let wingFgPx = 0;
  let vividPx = 0;
  let perimPx = 0;
  let rimPx = 0;
  let minX = w;
  let maxX = -1;

  for (let y = 0; y < bodyMaxY; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] < 64) continue;
      fgPx++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (x < wingLeftEnd || x >= wingRightStart) wingFgPx++;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC - minC;
      if (sat >= 75 && maxC >= 135) vividPx++;

      if (x > 0 && x < w - 1 && y > 0 && y < bodyMaxY - 1) {
        const adjBg =
          data[(y * w + (x - 1)) * 4 + 3] < 64 ||
          data[(y * w + (x + 1)) * 4 + 3] < 64 ||
          data[((y - 1) * w + x) * 4 + 3] < 64;
        if (adjBg) {
          perimPx++;
          if (maxC >= 110 || sat >= 50) rimPx++;
        }
      }
    }
  }

  const spanW = maxX >= minX ? (maxX - minX + 1) / Math.max(1, w) : 0;
  const wingFgPct = wingFgPx / Math.max(1, fgPx);
  const vividPct = vividPx / Math.max(1, fgPx);
  const rimPct = rimPx / Math.max(1, perimPx);

  const errors = [];
  const warnings = [];
  const t = ACTION_ENERGY_SPEC.thresholds;

  if (spanW < t.minSpanWError) {
    errors.push({
      code: 'static-narrow-silhouette',
      message: `Pose too narrow/static for over-the-top action standard (spanW ${(spanW * 100).toFixed(1)}% < ${(t.minSpanWError * 100).toFixed(0)}%; roster min 89.4%)`,
    });
  } else if (spanW < t.minSpanWWarn) {
    warnings.push({
      code: 'low-action-reach',
      message: `Moderate action reach (spanW ${(spanW * 100).toFixed(1)}% < ${(t.minSpanWWarn * 100).toFixed(0)}%) — push foreshortening/limbs wider into pop-out wings`,
    });
  }

  if (wingFgPct < t.minWingFgError) {
    errors.push({
      code: 'no-wing-breakout',
      message: `No dynamic wing breakout (outer-wing pixels ${(wingFgPct * 100).toFixed(1)}% < ${(t.minWingFgError * 100).toFixed(0)}%; roster min 10.8%) — extend limbs, weapons, hair, or VFX into left/right wings`,
    });
  } else if (wingFgPct < t.minWingFgWarn) {
    warnings.push({
      code: 'weak-wing-breakout',
      message: `Light wing breakout (${(wingFgPct * 100).toFixed(1)}% < ${(t.minWingFgWarn * 100).toFixed(0)}%) — verify dramatic Fighter Preview pop-out silhouette`,
    });
  }

  if (vividPct < t.minVividWarn) {
    warnings.push({
      code: 'low-kinetic-vfx',
      message: `Low high-chroma kinetic VFX/energy (${(vividPct * 100).toFixed(1)}% < ${(t.minVividWarn * 100).toFixed(0)}%) — verify explosive sparks, elemental surge, or vivid rim accents`,
    });
  }

  if (rimPct < t.minRimWarn) {
    warnings.push({
      code: 'weak-rim-separation',
      message: `Weak chiaroscuro rim-light separation (${(rimPct * 100).toFixed(1)}% < ${(t.minRimWarn * 100).toFixed(0)}%) — strengthen electric rim lighting against #000000`,
    });
  }

  return {
    passed: errors.length === 0,
    errors,
    warnings,
    metrics: {
      spanW,
      wingFgPct,
      vividPct,
      rimPct,
    },
    checklist: ACTION_ENERGY_SPEC.hallmarks.map((h) => ({ id: h.id, label: h.label })),
  };
}

// ============================================================
// UNIFIED PORTRAIT PIPELINE CLI
// Enforces: lock guard, archive/rollback, black-matte + seedBgPoints only
// (no unmultGlowRegions for new/unlocked fighters), over-the-top action energy
// gate, Retina 720/480/720 fast/ WebPs, contact + 2x QA zoom sheets, and
// SHA-256 hash verification.
// ============================================================

const ROOT = path.resolve(import.meta.dirname, '..');
const MANIFEST_PATH = path.join(ROOT, 'assets', 'portraits', 'manifest.json');
const ARCHIVE_ROOT = path.join(ROOT, 'assets', 'portraits', 'archive');
const PUBLIC_PORTRAITS = path.join(ROOT, 'public', 'assets', 'portraits');
const FAST_PORTRAITS = path.join(PUBLIC_PORTRAITS, 'fast');
const RETINA_FAST_SPECS = Object.freeze({
  photo: { width: 720, height: 720, quality: 72 },
  headshot: { width: 480, height: 600, quality: 72 },
  popout: { width: 720, height: 720, quality: 68, alphaQuality: 55 },
});

function sha256DataUri(buf, mime) {
  return crypto.createHash('sha256').update(`data:${mime};base64,${buf.toString('base64')}`, 'utf8').digest('hex');
}

function readManifest() {
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}

function writeManifest(manifest) {
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
}

function parseJpegDims(buf) {
  let i = 2;
  while (i < buf.length) {
    if (buf[i] !== 0xff) { i++; continue; }
    const marker = buf[i + 1];
    if (marker === 0xc0 || marker === 0xc2) {
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    const len = buf.readUInt16BE(i + 2);
    i += 2 + len;
  }
  return { width: 0, height: 0 };
}

function parseWebpDims(buf) {
  const tag = buf.toString('ascii', 12, 16);
  if (tag === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  if (tag === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  if (tag === 'VP8L') {
    const b = buf.readUInt32LE(21);
    return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
  }
  return { width: 0, height: 0 };
}

function parseKeyList(raw) {
  return String(raw || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function getArgValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 1 >= args.length) return null;
  const val = args[idx + 1];
  return val.startsWith('--') ? null : val;
}

function getSecondArgValue(args, flag) {
  const idx = args.indexOf(flag);
  if (idx === -1 || idx + 2 >= args.length) return null;
  const val = args[idx + 2];
  return val.startsWith('--') ? null : val;
}

function archiveFighterAssets(key, entry) {
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = path.join(ARCHIVE_ROOT, `${key}_${ts}`);
  fs.mkdirSync(dir, { recursive: true });
  const files = [
    ['photo.jpg', path.join(PUBLIC_PORTRAITS, 'photos', `${key}.jpg`)],
    ['headshot.jpg', path.join(PUBLIC_PORTRAITS, 'headshots', `${key}.jpg`)],
    ['base.webp', path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_base.webp`)],
    ['overhang.webp', path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_overhang.webp`)],
    ['fast_photo.webp', path.join(FAST_PORTRAITS, 'photos', `${key}.webp`)],
    ['fast_headshot.webp', path.join(FAST_PORTRAITS, 'headshots', `${key}.webp`)],
    ['fast_base.webp', path.join(FAST_PORTRAITS, 'popouts', `${key}_base.webp`)],
    ['fast_overhang.webp', path.join(FAST_PORTRAITS, 'popouts', `${key}_overhang.webp`)],
  ];
  if (entry?.sourcePath) {
    const rawAbs = path.join(ROOT, entry.sourcePath);
    if (fs.existsSync(rawAbs)) {
      files.push([`raw${path.extname(rawAbs)}`, rawAbs]);
    }
  }
  const saved = [];
  for (const [name, src] of files) {
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(dir, name));
      saved.push(name);
    }
  }
  fs.writeFileSync(path.join(dir, 'manifest-entry.json'), JSON.stringify(entry ?? null, null, 2) + '\n', 'utf8');
  return { dir, saved };
}

function generateFastWebps(key) {
  const pSrc = path.join(PUBLIC_PORTRAITS, 'photos', `${key}.jpg`);
  const hSrc = path.join(PUBLIC_PORTRAITS, 'headshots', `${key}.jpg`);
  const bSrc = path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_base.webp`);
  const oSrc = path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_overhang.webp`);

  const pDst = path.join(FAST_PORTRAITS, 'photos', `${key}.webp`);
  const hDst = path.join(FAST_PORTRAITS, 'headshots', `${key}.webp`);
  const bDst = path.join(FAST_PORTRAITS, 'popouts', `${key}_base.webp`);
  const oDst = path.join(FAST_PORTRAITS, 'popouts', `${key}_overhang.webp`);

  for (const d of [path.dirname(pDst), path.dirname(hDst), path.dirname(bDst)]) {
    fs.mkdirSync(d, { recursive: true });
  }

  execFileSync('convert', [pSrc, '-strip', '-resize', `${RETINA_FAST_SPECS.photo.width}x${RETINA_FAST_SPECS.photo.height}>`, '-quality', String(RETINA_FAST_SPECS.photo.quality), '-define', 'webp:method=5', pDst]);
  execFileSync('convert', [hSrc, '-strip', '-resize', `${RETINA_FAST_SPECS.headshot.width}x${RETINA_FAST_SPECS.headshot.height}>`, '-quality', String(RETINA_FAST_SPECS.headshot.quality), '-define', 'webp:method=5', hDst]);
  for (const [src, dst] of [[bSrc, bDst], [oSrc, oDst]]) {
    execFileSync('convert', [
      src, '-strip', '-resize', `${RETINA_FAST_SPECS.popout.width}x${RETINA_FAST_SPECS.popout.height}>`,
      '-quality', String(RETINA_FAST_SPECS.popout.quality),
      '-define', 'webp:lossless=false',
      '-define', 'webp:alpha-compression=1',
      '-define', 'webp:alpha-filtering=1',
      '-define', `webp:alpha-quality=${RETINA_FAST_SPECS.popout.alphaQuality}`,
      '-define', 'webp:method=5',
      dst,
    ]);
  }
}

function buildQaSheets(key, stageDir, rawPath, photoPath, hsPath, basePath, overhangPath) {
  const contactPath = path.join(stageDir, `${key}_contact-sheet.png`);
  const zoomPath = path.join(stageDir, `${key}_qa-zoom-sheet.png`);
  // Contact sheet: Raw | Full Photo | Headshot | Popout Base
  execFileSync('ffmpeg', [
    '-v', 'error', '-y',
    '-i', rawPath,
    '-i', photoPath,
    '-i', hsPath,
    '-i', basePath,
    '-filter_complex',
    '[0:v]scale=360:360[v0];[1:v]scale=360:360[v1];[2:v]scale=288:360,pad=360:360:(ow-iw)/2:0:black[v2];[3:v]scale=360:360[v3];[v0][v1][v2][v3]hstack=inputs=4[out]',
    '-map', '[out]',
    contactPath,
  ]);
  // 2x QA Zoom sheet: Headshot vs Overhang side by side at high resolution
  execFileSync('ffmpeg', [
    '-v', 'error', '-y',
    '-i', hsPath,
    '-i', overhangPath,
    '-filter_complex',
    '[0:v]scale=576:720[z0];[1:v]scale=720:720[z1];[z0][z1]hstack=inputs=2[out]',
    '-map', '[out]',
    zoomPath,
  ]);
  return { contactPath, zoomPath };
}

function decodeWebpRgbaScaled(filePath, size = 180) {
  const raw = execFileSync('ffmpeg', [
    '-v', 'error',
    '-i', filePath,
    '-vf', `scale=${size}:${size}`,
    '-f', 'rawvideo',
    '-pix_fmt', 'rgba',
    '-',
  ], { maxBuffer: 8 * 1024 * 1024 });
  return { data: new Uint8ClampedArray(raw), width: size, height: size };
}

function runAudit(manifest) {
  const issues = [];
  const legacyUnmult = [];
  const nonRetinaFast = [];
  const actionEnergyWarnings = [];
  const keys = Object.keys(manifest.fighters).sort();

  for (const key of keys) {
    const entry = manifest.fighters[key];
    const unmult = Array.isArray(entry.backdrop?.unmultGlowRegions) ? entry.backdrop.unmultGlowRegions : [];
    if (unmult.length > 0) {
      if (entry.locked) legacyUnmult.push(key);
      else issues.push(`${key}: unlocked/new entry uses banned backdrop.unmultGlowRegions`);
    }
    if (entry.locked && entry.status !== 'approved') {
      issues.push(`${key}: locked=true requires status="approved" (got "${entry.status}")`);
    }
    const pPath = path.join(PUBLIC_PORTRAITS, 'photos', `${key}.jpg`);
    const hPath = path.join(PUBLIC_PORTRAITS, 'headshots', `${key}.jpg`);
    const bPath = path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_base.webp`);
    const oPath = path.join(PUBLIC_PORTRAITS, 'popouts', `${key}_overhang.webp`);

    for (const [label, fPath, expectedMime, expectedHash, checkFn] of [
      ['photo', pPath, 'image/jpeg', entry.fullHash, (buf) => {
        const d = parseJpegDims(buf);
        return d.width === 720 && d.height === 720 ? null : `expected 720x720 (got ${d.width}x${d.height})`;
      }],
      ['headshot', hPath, 'image/jpeg', entry.headshotHash, (buf) => {
        const d = parseJpegDims(buf);
        return d.width === 480 && d.height === 600 ? null : `expected 480x600 (got ${d.width}x${d.height})`;
      }],
      ['base', bPath, 'image/webp', entry.popout?.baseHash, (buf) => {
        const d = parseWebpDims(buf);
        return d.width === 720 && d.height === 720 ? null : `expected 720x720 (got ${d.width}x${d.height})`;
      }],
      ['overhang', oPath, 'image/webp', entry.popout?.overhangHash, (buf) => {
        const d = parseWebpDims(buf);
        return d.width === 720 && d.height === 720 ? null : `expected 720x720 (got ${d.width}x${d.height})`;
      }],
    ]) {
      if (!fs.existsSync(fPath)) {
        issues.push(`${key}: missing canonical ${label} (${fPath})`);
        continue;
      }
      const buf = fs.readFileSync(fPath);
      const dimErr = checkFn(buf);
      if (dimErr) issues.push(`${key}: ${label} ${dimErr}`);
      if (entry.locked && expectedHash) {
        const actualHash = sha256DataUri(buf, expectedMime);
        if (actualHash !== expectedHash) {
          issues.push(`${key}: ${label} SHA-256 drift (expected ${expectedHash.slice(0, 12)}, got ${actualHash.slice(0, 12)})`);
        }
      }
    }

    if (fs.existsSync(bPath)) {
      const ae = analyzeActionEnergy(decodeWebpRgbaScaled(bPath, 180));
      for (const err of ae.errors) {
        issues.push(`${key}: action-energy ${err.code} — ${err.message}`);
      }
      for (const warn of ae.warnings) {
        actionEnergyWarnings.push(`${key}: ${warn.code}`);
      }
    }

    for (const [sub, ext, expW, expH] of [
      ['photos', '.webp', 720, 720],
      ['headshots', '.webp', 480, 600],
      ['popouts', '_base.webp', 720, 720],
      ['popouts', '_overhang.webp', 720, 720],
    ]) {
      const fp = path.join(FAST_PORTRAITS, sub, `${key}${ext}`);
      if (!fs.existsSync(fp)) {
        issues.push(`${key}: missing fast WebP ${fp}`);
        continue;
      }
      const d = parseWebpDims(fs.readFileSync(fp));
      if (d.width !== expW || d.height !== expH) {
        nonRetinaFast.push(`${key}:${sub}${ext}=${d.width}x${d.height}`);
      }
    }
  }

  return {
    totalFighters: keys.length,
    lockedCount: keys.filter((k) => manifest.fighters[k].locked).length,
    legacyUnmultCount: legacyUnmult.length,
    nonRetinaFastCount: nonRetinaFast.length,
    actionEnergyWarningCount: actionEnergyWarnings.length,
    issues,
  };
}

function printPromptBrief(key) {
  console.log(`=== OVER-THE-TOP ACTION ENERGY PORTRAIT BRIEF (${key || '<fighter_key>'}) ===
Style Anchor: ${ACTION_ENERGY_SPEC.styleAnchor}

MANDATORY 5 OVER-THE-TOP 90s-ARCADE ACTION HALLMARKS:
${ACTION_ENERGY_SPEC.hallmarks.map((h, i) => `  ${i + 1}. ${h.label}: ${h.requirement}`).join('\n')}

FRAMING & CANON GUARDRAILS:
  - 1:1 square (1024x1024) on pure solid #000000 black studio backdrop (no checkerboards, no guide bars).
  - Core head/torso centered in inner 2:3 band (16.7%-83.3% X), eyes ~18-25% Y, chin ~30-33% Y.
  - 2-4% clean pure #000000 margins on top, left, and right; ONLY lower thighs/legs exit the bottom margin.
  - Flip-safe (passes horizontal scaleX(-1) mirror; no legible text, no flat 90-degree profile).
  - Strict hand wear & weapon fidelity (L:5 / R:5 fingers, rare open palm, zero generic wrist rings).

AUTOMATED PIPELINE ACTION-ENERGY GATE (analyzeActionEnergy):
  - Blocking errors: spanW < 76% (static-narrow-silhouette), outer-wing pixels < 4% (no-wing-breakout)
  - Warnings: spanW < 84%, outer-wing pixels < 8%, vivid kinetic VFX < 3%, rim separation < 15%
  - Matting: pure black-matte + seedBgPoints ONLY (backdrop.unmultGlowRegions is banned).
`);
}

function printCliHelp() {
  console.log(`Unified Portrait Pipeline CLI (scripts/import-portraits.mjs)

Commands:
  --audit                                              Verify locks, dims, Retina fast WebPs, unmult ban, and action-energy gate
  --prompt-brief [<key>]                               Print Over-the-Top Action Energy + Ryu/Cammy painterly realism prompt brief
  --list                                               List fighters and lock status
  --unlock <k1,k2>                                     Unlock fighters before staging/ingesting
  --lock <k1,k2>                                       Recompute SHA-256 hashes and lock approved fighters
  --stage-candidate <key> [candidateFile] --out <dir>  Stage assets + contact/2x QA zoom sheets + Quality & Action-Energy gates
  --ingest <key> [approvedFile] [--stage <dir>]        Archive old assets, enforce lock/unmult/QA/action-energy gates, install canonical + Retina fast WebPs
  --rollback <key>                                     Restore the most recent archive snapshot for <key>
  --optimize-fast [<k1,k2>]                            Regenerate Retina 720/480/720 fast WebPs from canonical assets
`);
}

async function runCli(args) {
  if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
    printCliHelp();
    return;
  }

  if (args.includes('--prompt-brief')) {
    printPromptBrief(getArgValue(args, '--prompt-brief'));
    return;
  }

  const manifest = readManifest();

  if (args.includes('--list')) {
    const keys = Object.keys(manifest.fighters).sort();
    for (const k of keys) {
      const e = manifest.fighters[k];
      const u = Array.isArray(e.backdrop?.unmultGlowRegions) && e.backdrop.unmultGlowRegions.length > 0 ? ' [legacy-unmult]' : '';
      console.log(`${k.padEnd(14)} status=${String(e.status).padEnd(10)} locked=${Boolean(e.locked)}${u}`);
    }
    return;
  }

  if (args.includes('--audit')) {
    const report = runAudit(manifest);
    console.log(JSON.stringify(report, null, 2));
    if (report.issues.length > 0) process.exit(1);
    return;
  }

  const unlockRaw = getArgValue(args, '--unlock');
  if (unlockRaw) {
    for (const k of parseKeyList(unlockRaw)) {
      if (!manifest.fighters[k]) throw new Error(`Unknown fighter: ${k}`);
      manifest.fighters[k].locked = false;
      console.log(`Unlocked: ${k}`);
    }
    writeManifest(manifest);
    return;
  }

  const lockRaw = getArgValue(args, '--lock');
  if (lockRaw) {
    for (const k of parseKeyList(lockRaw)) {
      const e = manifest.fighters[k];
      if (!e) throw new Error(`Unknown fighter: ${k}`);
      const pBuf = fs.readFileSync(path.join(PUBLIC_PORTRAITS, 'photos', `${k}.jpg`));
      const hBuf = fs.readFileSync(path.join(PUBLIC_PORTRAITS, 'headshots', `${k}.jpg`));
      const bBuf = fs.readFileSync(path.join(PUBLIC_PORTRAITS, 'popouts', `${k}_base.webp`));
      const oBuf = fs.readFileSync(path.join(PUBLIC_PORTRAITS, 'popouts', `${k}_overhang.webp`));
      e.fullHash = sha256DataUri(pBuf, 'image/jpeg');
      e.headshotHash = sha256DataUri(hBuf, 'image/jpeg');
      e.popout.baseHash = sha256DataUri(bBuf, 'image/webp');
      e.popout.overhangHash = sha256DataUri(oBuf, 'image/webp');
      e.status = 'approved';
      e.locked = true;
      console.log(`Locked: ${k}`);
    }
    writeManifest(manifest);
    return;
  }

  if (args.includes('--optimize-fast')) {
    const idx = args.indexOf('--optimize-fast');
    const explicit = args[idx + 1] && !args[idx + 1].startsWith('--') ? parseKeyList(args[idx + 1]) : null;
    const keys = explicit || Object.keys(manifest.fighters).sort();
    for (const k of keys) {
      generateFastWebps(k);
    }
    console.log(`Regenerated Retina 720/480/720 fast WebPs for ${keys.length} fighter(s).`);
    return;
  }

  const stageKey = getArgValue(args, '--stage-candidate');
  if (stageKey) {
    const entry = manifest.fighters[stageKey];
    const explicitSrc = getSecondArgValue(args, '--stage-candidate');
    if (!entry && !explicitSrc) {
      throw new Error(`Unknown fighter "${stageKey}". Provide a candidate image path: --stage-candidate ${stageKey} <path/to/raw.jpg>`);
    }
    const unmult = Array.isArray(entry?.backdrop?.unmultGlowRegions) ? entry.backdrop.unmultGlowRegions : [];
    if (unmult.length > 0) {
      throw new Error(`Fighter "${stageKey}" defines banned backdrop.unmultGlowRegions. Remove it and use pure black-matte + seedBgPoints.`);
    }
    const outDir = path.resolve(ROOT, getArgValue(args, '--out') || path.join('.playwright-cli', 'portrait-stage', stageKey));
    fs.mkdirSync(outDir, { recursive: true });
    const srcPath = explicitSrc ? path.resolve(ROOT, explicitSrc) : path.join(ROOT, entry.sourcePath);
    if (!fs.existsSync(srcPath)) throw new Error(`Missing raw source: ${srcPath}`);

    const { removeBlackMatte } = await import('./process-portraits.mjs');
    const photoPath = path.join(outDir, `${stageKey}.jpg`);
    const hsPath = path.join(outDir, `${stageKey}_headshot.jpg`);
    const basePath = path.join(outDir, `${stageKey}_base.webp`);
    const overhangPath = path.join(outDir, `${stageKey}_overhang.webp`);

    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', srcPath, '-vf', 'scale=720:720:flags=lanczos,unsharp=3:3:0.35:3:3:0.0', '-q:v', '2', photoPath]);
    const rawRgba = execFileSync('ffmpeg', ['-v', 'error', '-i', srcPath, '-vf', 'scale=720:720:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 32 * 1024 * 1024 });
    const raw720 = { data: new Uint8ClampedArray(rawRgba), width: 720, height: 720 };
    const mat = removeBlackMatte(raw720, { ...(entry?.backdrop ?? {}), unmultGlowRegions: [] });
    const tapered = taperSquareEdgeEffects(mat, true);
    const overhang = applyOverhangMask(tapered, entry?.popout?.overhangMask ?? { maxY: 0.87, featherPx: 20 });
    const quality = analyzePortraitQuality(raw720, tapered, entry?.backdrop?.mode ?? 'black-matte', 'square');
    const actionEnergy = analyzeActionEnergy(tapered);

    let crop = entry?.crop;
    if (!crop) {
      const auto720 = computeAutoHeadshotCrop(tapered);
      const scale = 1024 / 720;
      crop = {
        x: Math.round(auto720.x * scale),
        y: Math.round(auto720.y * scale),
        w: Math.round(auto720.w * scale),
        h: Math.round(auto720.h * scale),
      };
    }
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', srcPath, '-vf', `crop=${crop.w}:${crop.h}:${crop.x}:${crop.y},scale=480:600:flags=lanczos,unsharp=3:3:0.35:3:3:0.0`, '-q:v', '2', hsPath]);

    for (const [img, dst] of [[tapered, basePath], [overhang, overhangPath]]) {
      execFileSync(
        'ffmpeg',
        ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', '720x720', '-i', '-', '-c:v', 'libwebp', '-quality', '90', '-compression_level', '5', dst],
        { input: Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength) },
      );
    }

    const sheets = buildQaSheets(stageKey, outDir, srcPath, photoPath, hsPath, basePath, overhangPath);
    const resultPath = path.join(outDir, 'results.json');
    const payload = { key: stageKey, crop, quality, actionEnergy, photoPath, hsPath, basePath, overhangPath, ...sheets };
    fs.writeFileSync(resultPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify({ key: stageKey, quality, actionEnergy, resultPath, ...sheets }, null, 2));
    return;
  }

  const ingestKey = getArgValue(args, '--ingest');
  if (ingestKey) {
    const entry = manifest.fighters[ingestKey];
    if (!entry) throw new Error(`Unknown fighter: ${ingestKey} (add its manifest.json entry first)`);
    if (entry.locked) {
      throw new Error(`Fighter "${ingestKey}" is locked. Run: node scripts/import-portraits.mjs --unlock ${ingestKey}`);
    }
    const unmult = Array.isArray(entry.backdrop?.unmultGlowRegions) ? entry.backdrop.unmultGlowRegions : [];
    if (unmult.length > 0) {
      throw new Error(`Fighter "${ingestKey}" defines banned backdrop.unmultGlowRegions. Remove it before ingesting.`);
    }
    const allowQaErrors = args.includes('--allow-qa-errors');
    const allowLowAction = args.includes('--allow-low-action');
    const archived = archiveFighterAssets(ingestKey, entry);

    const newRawArg = getSecondArgValue(args, '--ingest');
    if (newRawArg) {
      const absNewRaw = path.resolve(ROOT, newRawArg);
      if (!fs.existsSync(absNewRaw)) throw new Error(`Missing approved raw file: ${absNewRaw}`);
      const ext = path.extname(absNewRaw).toLowerCase() || '.jpg';
      const relTarget = `assets/portraits/raw/${ingestKey}${ext}`;
      fs.copyFileSync(absNewRaw, path.join(ROOT, relTarget));
      entry.sourcePath = relTarget;
    }

    const stageDir = getArgValue(args, '--stage');
    if (stageDir) {
      const absStage = path.resolve(ROOT, stageDir);
      const resPath = path.join(absStage, 'results.json');
      if (fs.existsSync(resPath)) {
        const stagedRes = JSON.parse(fs.readFileSync(resPath, 'utf8'));
        if (!allowQaErrors && stagedRes.quality && !stagedRes.quality.passed) {
          throw new Error(`Staged portrait for "${ingestKey}" failed QA errors: ${JSON.stringify(stagedRes.quality.errors)}`);
        }
        if (!allowLowAction && stagedRes.actionEnergy && !stagedRes.actionEnergy.passed) {
          throw new Error(`Staged portrait for "${ingestKey}" failed Over-the-Top Action Energy gate: ${JSON.stringify(stagedRes.actionEnergy.errors)}`);
        }
      }
      fs.copyFileSync(path.join(absStage, `${ingestKey}.jpg`), path.join(PUBLIC_PORTRAITS, 'photos', `${ingestKey}.jpg`));
      fs.copyFileSync(path.join(absStage, `${ingestKey}_headshot.jpg`), path.join(PUBLIC_PORTRAITS, 'headshots', `${ingestKey}.jpg`));
      fs.copyFileSync(path.join(absStage, `${ingestKey}_base.webp`), path.join(PUBLIC_PORTRAITS, 'popouts', `${ingestKey}_base.webp`));
      fs.copyFileSync(path.join(absStage, `${ingestKey}_overhang.webp`), path.join(PUBLIC_PORTRAITS, 'popouts', `${ingestKey}_overhang.webp`));
      generateFastWebps(ingestKey);
      entry.fullHash = sha256DataUri(fs.readFileSync(path.join(PUBLIC_PORTRAITS, 'photos', `${ingestKey}.jpg`)), 'image/jpeg');
      entry.headshotHash = sha256DataUri(fs.readFileSync(path.join(PUBLIC_PORTRAITS, 'headshots', `${ingestKey}.jpg`)), 'image/jpeg');
      entry.popout.baseHash = sha256DataUri(fs.readFileSync(path.join(PUBLIC_PORTRAITS, 'popouts', `${ingestKey}_base.webp`)), 'image/webp');
      entry.popout.overhangHash = sha256DataUri(fs.readFileSync(path.join(PUBLIC_PORTRAITS, 'popouts', `${ingestKey}_overhang.webp`)), 'image/webp');
      entry.status = 'approved';
      entry.locked = false;
    } else {
      const { processPortraitKey } = await import('./process-portraits.mjs');
      const proc = processPortraitKey(ingestKey, manifest, {
        allowLocked: false,
        allowLegacyUnmult: false,
        allowLowAction,
        autoLock: false,
      });
      if (!allowQaErrors && !proc.quality.passed) {
        throw new Error(`Portrait for "${ingestKey}" failed QA errors: ${JSON.stringify(proc.quality.errors)}`);
      }
    }
    writeManifest(manifest);
    console.log(JSON.stringify({
      key: ingestKey,
      archived: archived.dir,
      locked: false,
      nextStep: `Inspect at 2x zoom (including all 5 Over-the-Top Action Energy hallmarks), then run: node scripts/import-portraits.mjs --lock ${ingestKey}`,
    }, null, 2));
    return;
  }

  const rollbackKey = getArgValue(args, '--rollback');
  if (rollbackKey) {
    if (!fs.existsSync(ARCHIVE_ROOT)) throw new Error(`No archive directory found at ${ARCHIVE_ROOT}`);
    const candidates = fs.readdirSync(ARCHIVE_ROOT)
      .filter((name) => name.startsWith(`${rollbackKey}_`))
      .sort()
      .reverse();
    if (candidates.length === 0) throw new Error(`No archived snapshots found for "${rollbackKey}"`);
    const snapDir = path.join(ARCHIVE_ROOT, candidates[0]);
    const copies = [
      ['photo.jpg', path.join(PUBLIC_PORTRAITS, 'photos', `${rollbackKey}.jpg`)],
      ['headshot.jpg', path.join(PUBLIC_PORTRAITS, 'headshots', `${rollbackKey}.jpg`)],
      ['base.webp', path.join(PUBLIC_PORTRAITS, 'popouts', `${rollbackKey}_base.webp`)],
      ['overhang.webp', path.join(PUBLIC_PORTRAITS, 'popouts', `${rollbackKey}_overhang.webp`)],
      ['fast_photo.webp', path.join(FAST_PORTRAITS, 'photos', `${rollbackKey}.webp`)],
      ['fast_headshot.webp', path.join(FAST_PORTRAITS, 'headshots', `${rollbackKey}.webp`)],
      ['fast_base.webp', path.join(FAST_PORTRAITS, 'popouts', `${rollbackKey}_base.webp`)],
      ['fast_overhang.webp', path.join(FAST_PORTRAITS, 'popouts', `${rollbackKey}_overhang.webp`)],
    ];
    for (const [srcName, dst] of copies) {
      const src = path.join(snapDir, srcName);
      if (fs.existsSync(src)) fs.copyFileSync(src, dst);
    }
    const savedEntry = JSON.parse(fs.readFileSync(path.join(snapDir, 'manifest-entry.json'), 'utf8'));
    if (savedEntry?.sourcePath) {
      const ext = path.extname(savedEntry.sourcePath);
      const rawSnap = path.join(snapDir, `raw${ext}`);
      if (fs.existsSync(rawSnap)) fs.copyFileSync(rawSnap, path.join(ROOT, savedEntry.sourcePath));
    }
    if (savedEntry) {
      manifest.fighters[rollbackKey] = savedEntry;
      writeManifest(manifest);
    }
    console.log(`Rolled back ${rollbackKey} from ${snapDir}`);
    return;
  }

  throw new Error(`Unrecognized arguments: ${args.join(' ')}. Run with --help for usage.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli(process.argv.slice(2)).catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
