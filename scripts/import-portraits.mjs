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
