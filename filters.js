/**
 * SKETCH STUDIO — IMAGE FILTERS
 * Pure client-side Canvas pixel manipulation.
 * No external libraries, no network calls.
 */

/* ═══════════════════════════════════════════════════════════
   UTILITIES
═══════════════════════════════════════════════════════════ */

function clamp(v, lo = 0, hi = 255) {
  return v < lo ? lo : v > hi ? hi : v;
}

function getGrayscale(r, g, b) {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

function gaussianKernel(radius, sigma) {
  const size = 2 * radius + 1;
  const kernel = new Float32Array(size * size);
  const s2 = 2 * sigma * sigma;
  let sum = 0;
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      const val = Math.exp(-(x * x + y * y) / s2) / (Math.PI * s2);
      kernel[(y + radius) * size + (x + radius)] = val;
      sum += val;
    }
  }
  for (let i = 0; i < kernel.length; i++) kernel[i] /= sum;
  return kernel;
}

function applyKernel(data, w, h, kernel, radius) {
  const out = new Uint8ClampedArray(data.length);
  const size = 2 * radius + 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let ky = 0; ky < size; ky++) {
        for (let kx = 0; kx < size; kx++) {
          const px = clamp(x + kx - radius, 0, w - 1);
          const py = clamp(y + ky - radius, 0, h - 1);
          const idx = (py * w + px) * 4;
          const k = kernel[ky * size + kx];
          r += data[idx]     * k;
          g += data[idx + 1] * k;
          b += data[idx + 2] * k;
          a += data[idx + 3] * k;
        }
      }
      const i = (y * w + x) * 4;
      out[i]     = clamp(r);
      out[i + 1] = clamp(g);
      out[i + 2] = clamp(b);
      out[i + 3] = clamp(a);
    }
  }
  return out;
}

function gaussianBlur(data, w, h, radius, sigma) {
  // Separable 1-D passes for speed
  radius = Math.max(1, Math.round(radius));
  sigma  = sigma || radius / 2.5;
  const size = 2 * radius + 1;
  const k1d  = new Float32Array(size);
  const s2   = 2 * sigma * sigma;
  let sum = 0;
  for (let i = 0; i < size; i++) {
    const d = i - radius;
    k1d[i] = Math.exp(-(d * d) / s2);
    sum += k1d[i];
  }
  for (let i = 0; i < size; i++) k1d[i] /= sum;

  const tmp = new Float32Array(data.length);
  // horizontal
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r=0,g=0,b=0,a=0;
      for (let i = 0; i < size; i++) {
        const px = clamp(x + i - radius, 0, w - 1);
        const idx = (y * w + px) * 4;
        r += data[idx]   * k1d[i];
        g += data[idx+1] * k1d[i];
        b += data[idx+2] * k1d[i];
        a += data[idx+3] * k1d[i];
      }
      const j = (y * w + x) * 4;
      tmp[j]=r; tmp[j+1]=g; tmp[j+2]=b; tmp[j+3]=a;
    }
  }
  // vertical
  const out = new Uint8ClampedArray(data.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r=0,g=0,b=0,a=0;
      for (let i = 0; i < size; i++) {
        const py = clamp(y + i - radius, 0, h - 1);
        const idx = (py * w + x) * 4;
        r += tmp[idx]   * k1d[i];
        g += tmp[idx+1] * k1d[i];
        b += tmp[idx+2] * k1d[i];
        a += tmp[idx+3] * k1d[i];
      }
      const j = (y * w + x) * 4;
      out[j]=clamp(r); out[j+1]=clamp(g); out[j+2]=clamp(b); out[j+3]=clamp(a);
    }
  }
  return out;
}

/** Color-dodge blend: result = base / (1 - blend) */
function colorDodge(base, blend) {
  if (blend === 255) return 255;
  return clamp(Math.round((base * 255) / (255 - blend)));
}

/** Bilateral filter for edge-preserving smooth */
function bilateralFilter(data, w, h, spatialSigma, rangeSigma) {
  const out = new Uint8ClampedArray(data.length);
  const radius = Math.max(1, Math.round(spatialSigma * 2));
  const s2 = 2 * spatialSigma * spatialSigma;
  const r2 = 2 * rangeSigma  * rangeSigma;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ci = (y * w + x) * 4;
      const cr = data[ci], cg = data[ci+1], cb = data[ci+2];
      let wr=0,wg=0,wb=0, nr=0,ng=0,nb=0;
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const px = clamp(x+dx, 0, w-1);
          const py = clamp(y+dy, 0, h-1);
          const ni = (py * w + px) * 4;
          const spatial = Math.exp(-(dx*dx+dy*dy) / s2);
          const dr = data[ni]-cr, dg=data[ni+1]-cg, db=data[ni+2]-cb;
          const range = Math.exp(-(dr*dr+dg*dg+db*db) / r2);
          const w_ = spatial * range;
          nr += data[ni]   * w_;
          ng += data[ni+1] * w_;
          nb += data[ni+2] * w_;
          wr += w_; wg += w_; wb += w_;
        }
      }
      out[ci]   = clamp(nr/wr);
      out[ci+1] = clamp(ng/wg);
      out[ci+2] = clamp(nb/wb);
      out[ci+3] = data[ci+3];
    }
  }
  return out;
}

/** Sobel gradient magnitude */
function sobelEdge(gray, w, h) {
  const edges = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const tl = gray[(y-1)*w+(x-1)], tc = gray[(y-1)*w+x], tr = gray[(y-1)*w+(x+1)];
      const ml = gray[ y   *w+(x-1)],                        mr = gray[ y   *w+(x+1)];
      const bl = gray[(y+1)*w+(x-1)], bc = gray[(y+1)*w+x], br = gray[(y+1)*w+(x+1)];
      const gx = -tl - 2*ml - bl + tr + 2*mr + br;
      const gy = -tl - 2*tc - tr + bl + 2*bc + br;
      edges[i] = Math.sqrt(gx*gx + gy*gy);
    }
  }
  return edges;
}

/** Simple non-maximum suppression for Canny */
function nonMaxSuppress(mag, dir, w, h) {
  const out = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const angle = dir[i] * 180 / Math.PI;
      const a = ((angle % 180) + 180) % 180;
      let n1, n2;
      if (a < 22.5 || a >= 157.5)      { n1 = mag[y*w+(x-1)]; n2 = mag[y*w+(x+1)]; }
      else if (a < 67.5)               { n1 = mag[(y-1)*w+(x+1)]; n2 = mag[(y+1)*w+(x-1)]; }
      else if (a < 112.5)              { n1 = mag[(y-1)*w+x]; n2 = mag[(y+1)*w+x]; }
      else                             { n1 = mag[(y-1)*w+(x-1)]; n2 = mag[(y+1)*w+(x+1)]; }
      out[i] = (mag[i] >= n1 && mag[i] >= n2) ? mag[i] : 0;
    }
  }
  return out;
}

/** Normalize float array to [0,255] */
function normalize(arr) {
  let max = 0;
  for (let i = 0; i < arr.length; i++) if (arr[i] > max) max = arr[i];
  if (max === 0) return arr;
  const out = new Float32Array(arr.length);
  for (let i = 0; i < arr.length; i++) out[i] = arr[i] * 255 / max;
  return out;
}

/* ═══════════════════════════════════════════════════════════
   FILTER IMPLEMENTATIONS
═══════════════════════════════════════════════════════════ */

const Filters = {};

/**
 * 1. REALISTIC PENCIL SKETCH
 * Classic grayscale + gaussian-blur color-dodge method.
 */
Filters.pencilSketch = function(imageData, opts = {}) {
  const { intensity = 0.7, edgeStrength = 0.6, shading = 0.5 } = opts;
  const { data, width: w, height: h } = imageData;
  const out = new ImageData(w, h);

  // Step 1: grayscale
  const gray = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) {
    gray[i] = getGrayscale(data[i*4], data[i*4+1], data[i*4+2]);
  }

  // Step 2: inverted gray
  const invGray = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const v = 255 - gray[i];
    invGray[i*4]=v; invGray[i*4+1]=v; invGray[i*4+2]=v; invGray[i*4+3]=255;
  }

  // Step 3: blur the inverted image
  const blurRadius = Math.round(3 + intensity * 12);
  const blurred = gaussianBlur(invGray, w, h, blurRadius);

  // Step 4: dodge blend
  for (let i = 0; i < w * h; i++) {
    const base   = gray[i];
    const blend  = blurred[i * 4];
    let result   = colorDodge(base, blend);
    // shading: blend back some of the original gray
    result = clamp(Math.round(result * (1 - shading * 0.25) + gray[i] * shading * 0.25 * 0.5));
    const v = clamp(Math.round(result * (0.85 + edgeStrength * 0.15)));
    out.data[i*4]=v; out.data[i*4+1]=v; out.data[i*4+2]=v; out.data[i*4+3]=255;
  }
  return out;
};

/**
 * 2. DETAILED OUTLINE SKETCH
 * Bilateral filter + Sobel edge with clean white paper look.
 */
Filters.outlineSketch = function(imageData, opts = {}) {
  const { intensity = 0.7, edgeStrength = 0.8, shading = 0.3 } = opts;
  const { data, width: w, height: h } = imageData;
  const out = new ImageData(w, h);

  // Bilateral smooth to reduce noise
  const smooth = bilateralFilter(data, w, h, 3, 40);

  // Grayscale
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    gray[i] = getGrayscale(smooth[i*4], smooth[i*4+1], smooth[i*4+2]);
  }

  // Blur for DoG (Difference of Gaussians)
  const g1flat = new Uint8ClampedArray(w*h*4);
  const g2flat = new Uint8ClampedArray(w*h*4);
  for (let i = 0; i < w*h; i++) {
    const v = gray[i];
    g1flat[i*4]=v; g1flat[i*4+1]=v; g1flat[i*4+2]=v; g1flat[i*4+3]=255;
    g2flat[i*4]=v; g2flat[i*4+1]=v; g2flat[i*4+2]=v; g2flat[i*4+3]=255;
  }
  const r1 = Math.max(1, Math.round(1 + intensity * 2));
  const r2 = Math.max(2, Math.round(2 + intensity * 5));
  const b1 = gaussianBlur(g1flat, w, h, r1);
  const b2 = gaussianBlur(g2flat, w, h, r2);

  // DoG edges
  for (let i = 0; i < w * h; i++) {
    const dog = (b1[i*4] - b2[i*4]) * edgeStrength * 6;
    const edge = clamp(255 - Math.abs(dog) * 3);
    // slight shading
    const shade = clamp(gray[i] * (0.4 + shading * 0.4) + 200);
    const v = Math.round(edge * (0.6 + shading * 0.3) + shade * 0.1);
    const final = clamp(v);
    out.data[i*4]=final; out.data[i*4+1]=final; out.data[i*4+2]=final; out.data[i*4+3]=255;
  }
  return out;
};

/**
 * 3. CHARCOAL DRAWING
 * Heavy smudged look with layered darks and grainy texture.
 */
Filters.charcoal = function(imageData, opts = {}) {
  const { intensity = 0.6, edgeStrength = 0.7, shading = 0.6 } = opts;
  const { data, width: w, height: h } = imageData;
  const out = new ImageData(w, h);

  // Grayscale + contrast boost
  const gray = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    let v = getGrayscale(data[i*4], data[i*4+1], data[i*4+2]);
    // Increase contrast
    v = clamp((v - 128) * (1 + shading * 0.5) + 128);
    gray[i*4]=v; gray[i*4+1]=v; gray[i*4+2]=v; gray[i*4+3]=255;
  }

  // Mild blur to smooth
  const blurred = gaussianBlur(gray, w, h, 1 + Math.round(intensity * 2));

  // Edges
  const grayVals = new Float32Array(w * h);
  for (let i = 0; i < w*h; i++) grayVals[i] = blurred[i*4];
  const edges = sobelEdge(grayVals, w, h);
  const normEdges = normalize(edges);

  // Grain texture using pseudo-random
  const grain = new Float32Array(w * h);
  let seed = 42;
  for (let i = 0; i < w * h; i++) {
    seed = (seed * 1664525 + 1013904223) & 0xffffffff;
    grain[i] = ((seed >>> 0) / 0xffffffff) * 2 - 1;
  }

  for (let i = 0; i < w * h; i++) {
    let v = blurred[i*4];
    // Charcoal smudge: darken shadows, add grain
    const edge = normEdges[i];
    const grainAmt = grain[i] * 20 * intensity;
    v = clamp(v + grainAmt);
    // Blend in edges for charcoal strokes
    v = clamp(v - edge * edgeStrength * 0.5);
    // Tonal shift toward warm grey
    const r = clamp(v - 5);
    const g = clamp(v);
    const b = clamp(v + 8);
    out.data[i*4]=r; out.data[i*4+1]=g; out.data[i*4+2]=b; out.data[i*4+3]=255;
  }
  return out;
};

/**
 * 4. INK SKETCH
 * High-contrast B&W with bold lines, like ink on paper.
 */
Filters.inkSketch = function(imageData, opts = {}) {
  const { intensity = 0.7, edgeStrength = 0.9, shading = 0.4 } = opts;
  const { data, width: w, height: h } = imageData;
  const out = new ImageData(w, h);

  // Grayscale
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w*h; i++) {
    gray[i] = getGrayscale(data[i*4], data[i*4+1], data[i*4+2]);
  }

  // Blur for smoothing
  const flatGray = new Uint8ClampedArray(w*h*4);
  for (let i = 0; i < w*h; i++) {
    const v = gray[i];
    flatGray[i*4]=v; flatGray[i*4+1]=v; flatGray[i*4+2]=v; flatGray[i*4+3]=255;
  }
  const blurred = gaussianBlur(flatGray, w, h, Math.round(1 + intensity * 2));

  // Edges via Sobel
  const bGray = new Float32Array(w*h);
  for (let i = 0; i < w*h; i++) bGray[i] = blurred[i*4];
  const edges = sobelEdge(bGray, w, h);
  const normEdges = normalize(edges);

  // Threshold-based rendering
  const edgeThresh = (1 - edgeStrength) * 120;
  const toneThresh = shading * 200 + 100;

  for (let i = 0; i < w * h; i++) {
    const e = normEdges[i];
    const t = bGray[i];
    let v;
    if (e > edgeThresh) {
      // Edge pixel → ink black
      v = clamp(255 - e * 2);
    } else if (t < toneThresh && shading > 0.3) {
      // Dark tonal area → ink stipple
      const stipple = ((i * 97 + (i >> 8) * 23) % 255);
      v = stipple > (t * 1.2) ? 255 : 0;
    } else {
      v = 255;
    }
    out.data[i*4]=v; out.data[i*4+1]=v; out.data[i*4+2]=v; out.data[i*4+3]=255;
  }
  return out;
};

/**
 * 5. OIL PAINTING EFFECT
 * Oil painting simulation via histogram-based intensity binning.
 */
Filters.oilPainting = function(imageData, opts = {}) {
  const { intensity = 0.6, edgeStrength = 0.5, shading = 0.5 } = opts;
  const { data, width: w, height: h } = imageData;
  const out = new ImageData(w, h);

  const radius = Math.max(2, Math.round(2 + intensity * 4));
  const levels = Math.max(4, Math.round(4 + intensity * 8));

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Histogram per-channel
      const rSum = new Float32Array(levels);
      const gSum = new Float32Array(levels);
      const bSum = new Float32Array(levels);
      const cnt  = new Uint32Array(levels);

      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const px = clamp(x + dx, 0, w - 1);
          const py = clamp(y + dy, 0, h - 1);
          const idx = (py * w + px) * 4;
          const r_ = data[idx];
          const g_ = data[idx+1];
          const b_ = data[idx+2];
          const lum = Math.round(((r_+g_+b_)/3) * (levels - 1) / 255);
          const bin = clamp(lum, 0, levels-1);
          rSum[bin] += r_;
          gSum[bin] += g_;
          bSum[bin] += b_;
          cnt[bin]++;
        }
      }

      // Find the most frequent intensity bin
      let maxBin = 0, maxCount = 0;
      for (let b = 0; b < levels; b++) {
        if (cnt[b] > maxCount) { maxCount = cnt[b]; maxBin = b; }
      }

      const ci = (y * w + x) * 4;
      out.data[ci]   = clamp(rSum[maxBin] / maxCount);
      out.data[ci+1] = clamp(gSum[maxBin] / maxCount);
      out.data[ci+2] = clamp(bSum[maxBin] / maxCount);
      out.data[ci+3] = 255;
    }
  }

  // Optional saturation boost for painterly look
  for (let i = 0; i < w * h; i++) {
    const ri = i * 4;
    const r = out.data[ri], g = out.data[ri+1], b = out.data[ri+2];
    const avg = (r + g + b) / 3;
    const sat = 1 + (edgeStrength * 0.6);
    out.data[ri]   = clamp(avg + (r - avg) * sat);
    out.data[ri+1] = clamp(avg + (g - avg) * sat);
    out.data[ri+2] = clamp(avg + (b - avg) * sat);
  }

  return out;
};

/**
 * 6. CARTOON STYLE
 * Bilateral smooth + quantized color + edge overlay.
 */
Filters.cartoon = function(imageData, opts = {}) {
  const { intensity = 0.6, edgeStrength = 0.8, shading = 0.5, colorPreservation = 0.8 } = opts;
  const { data, width: w, height: h } = imageData;
  const out = new ImageData(w, h);

  // Step 1: bilateral filter for smooth regions
  const smooth = bilateralFilter(data, w, h, 4, 35);

  // Step 2: color quantization
  const levels = Math.max(3, Math.round(3 + (1 - intensity) * 5));
  const step = Math.round(255 / levels);
  const quantized = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const qi = i * 4;
    quantized[qi]   = Math.round(smooth[qi]   / step) * step;
    quantized[qi+1] = Math.round(smooth[qi+1] / step) * step;
    quantized[qi+2] = Math.round(smooth[qi+2] / step) * step;
    quantized[qi+3] = 255;
  }

  // Step 3: grayscale edges
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w*h; i++) {
    gray[i] = getGrayscale(smooth[i*4], smooth[i*4+1], smooth[i*4+2]);
  }
  const edges = sobelEdge(gray, w, h);
  const normEdges = normalize(edges);
  const edgeThresh = (1 - edgeStrength) * 80;

  // Step 4: overlay black edges
  for (let i = 0; i < w * h; i++) {
    const ei = i * 4;
    const edge = normEdges[i];
    const isEdge = edge > edgeThresh;
    if (isEdge) {
      const darkness = clamp(1 - edge * 0.008);
      out.data[ei]   = clamp(quantized[ei]   * darkness * 0.3);
      out.data[ei+1] = clamp(quantized[ei+1] * darkness * 0.3);
      out.data[ei+2] = clamp(quantized[ei+2] * darkness * 0.3);
    } else {
      out.data[ei]   = quantized[ei];
      out.data[ei+1] = quantized[ei+1];
      out.data[ei+2] = quantized[ei+2];
    }
    out.data[ei+3] = 255;
  }
  return out;
};

/**
 * 7. COLORED PENCIL
 * Grayscale pencil base with original colors blended through.
 */
Filters.coloredPencil = function(imageData, opts = {}) {
  const { intensity = 0.65, edgeStrength = 0.6, shading = 0.5, colorPreservation = 0.6 } = opts;
  const { data, width: w, height: h } = imageData;
  const out = new ImageData(w, h);

  // Generate pencil sketch base
  const pencil = Filters.pencilSketch(imageData, { intensity, edgeStrength, shading });

  // Blend pencil (luminance layer) with original color
  for (let i = 0; i < w * h; i++) {
    const pi = i * 4;
    const pencilLum = pencil.data[pi]; // grayscale pencil value

    // Original color
    const r = data[pi], g = data[pi+1], b = data[pi+2];
    const origLum = getGrayscale(r, g, b);

    // Luminosity blend: keep pencil structure, add color
    const ratio = origLum > 0 ? pencilLum / origLum : 1;
    const cp = colorPreservation * 0.9;

    out.data[pi]   = clamp(r * ratio * cp + pencilLum * (1 - cp));
    out.data[pi+1] = clamp(g * ratio * cp + pencilLum * (1 - cp));
    out.data[pi+2] = clamp(b * ratio * cp + pencilLum * (1 - cp));
    out.data[pi+3] = 255;
  }
  return out;
};

/**
 * 8. TECHNICAL LINE ART
 * Ultra-clean precise edges like architectural/engineering drawing.
 */
Filters.technicalLineArt = function(imageData, opts = {}) {
  const { intensity = 0.7, edgeStrength = 0.9, shading = 0.2 } = opts;
  const { data, width: w, height: h } = imageData;
  const out = new ImageData(w, h);

  // Grayscale
  const gray = new Float32Array(w * h);
  for (let i = 0; i < w*h; i++) {
    gray[i] = getGrayscale(data[i*4], data[i*4+1], data[i*4+2]);
  }

  // Sharpen: unsharp mask
  const flatGray = new Uint8ClampedArray(w*h*4);
  for (let i = 0; i < w*h; i++) {
    const v = gray[i];
    flatGray[i*4]=v; flatGray[i*4+1]=v; flatGray[i*4+2]=v; flatGray[i*4+3]=255;
  }
  const blurred = gaussianBlur(flatGray, w, h, 1);
  const sharpened = new Float32Array(w * h);
  const sharpAmt = 1 + edgeStrength * 2;
  for (let i = 0; i < w * h; i++) {
    sharpened[i] = clamp(gray[i] * sharpAmt - blurred[i*4] * (sharpAmt - 1));
  }

  // Two-pass Sobel for direction info
  const edges = new Float32Array(w * h);
  const dirs  = new Float32Array(w * h);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      const tl=sharpened[(y-1)*w+(x-1)], tc=sharpened[(y-1)*w+x], tr=sharpened[(y-1)*w+(x+1)];
      const ml=sharpened[y*w+(x-1)],                               mr=sharpened[y*w+(x+1)];
      const bl=sharpened[(y+1)*w+(x-1)], bc=sharpened[(y+1)*w+x], br=sharpened[(y+1)*w+(x+1)];
      const gx = -tl - 2*ml - bl + tr + 2*mr + br;
      const gy = -tl - 2*tc - tr + bl + 2*bc + br;
      edges[idx] = Math.sqrt(gx*gx + gy*gy);
      dirs[idx] = Math.atan2(gy, gx);
    }
  }

  // Non-max suppression
  const thinEdges = nonMaxSuppress(edges, dirs, w, h);
  const normEdges = normalize(thinEdges);

  // Threshold and render
  const threshold = (1 - edgeStrength) * 50;

  // Halftone grid for subtle shading
  for (let i = 0; i < w * h; i++) {
    const edge = normEdges[i];
    const y_ = Math.floor(i / w);
    const x_ = i % w;

    let v;
    if (edge > threshold) {
      v = clamp(255 - edge * (1.5 + edgeStrength));
    } else {
      // Blueprint-like subtle crosshatch shading in darks
      if (shading > 0.3 && gray[i] < 80) {
        const hatch = ((x_ + y_) % 4 === 0) ? 180 : 245;
        v = hatch;
      } else {
        v = 255;
      }
    }
    // Blueprint tint: slight blue-white
    out.data[i*4]   = clamp(v - 10);
    out.data[i*4+1] = clamp(v - 4);
    out.data[i*4+2] = clamp(v + 2);
    out.data[i*4+3] = 255;
  }
  return out;
};

/* ═══════════════════════════════════════════════════════════
   STYLE REGISTRY
═══════════════════════════════════════════════════════════ */

const STYLES = [
  {
    id: 'pencilSketch',
    name: 'Pencil Sketch',
    icon: '✏️',
    fn: Filters.pencilSketch,
    controls: [
      { id: 'intensity',    label: 'Intensity',    min: 0.1, max: 1,   step: 0.05, default: 0.70 },
      { id: 'edgeStrength', label: 'Edge Strength',min: 0.1, max: 1,   step: 0.05, default: 0.60 },
      { id: 'shading',      label: 'Shading Depth',min: 0,   max: 1,   step: 0.05, default: 0.50 },
    ]
  },
  {
    id: 'outlineSketch',
    name: 'Outline Sketch',
    icon: '🖊️',
    fn: Filters.outlineSketch,
    controls: [
      { id: 'intensity',    label: 'Softness',     min: 0.1, max: 1,   step: 0.05, default: 0.60 },
      { id: 'edgeStrength', label: 'Edge Strength',min: 0.1, max: 1,   step: 0.05, default: 0.80 },
      { id: 'shading',      label: 'Tone Fill',    min: 0,   max: 1,   step: 0.05, default: 0.30 },
    ]
  },
  {
    id: 'charcoal',
    name: 'Charcoal',
    icon: '🪨',
    fn: Filters.charcoal,
    controls: [
      { id: 'intensity',    label: 'Grain Amount', min: 0.1, max: 1,   step: 0.05, default: 0.60 },
      { id: 'edgeStrength', label: 'Stroke Depth', min: 0.1, max: 1,   step: 0.05, default: 0.70 },
      { id: 'shading',      label: 'Contrast',     min: 0,   max: 1,   step: 0.05, default: 0.60 },
    ]
  },
  {
    id: 'inkSketch',
    name: 'Ink Sketch',
    icon: '🖋️',
    fn: Filters.inkSketch,
    controls: [
      { id: 'intensity',    label: 'Smoothing',    min: 0.1, max: 1,   step: 0.05, default: 0.70 },
      { id: 'edgeStrength', label: 'Threshold',    min: 0.1, max: 1,   step: 0.05, default: 0.90 },
      { id: 'shading',      label: 'Stippling',    min: 0,   max: 1,   step: 0.05, default: 0.40 },
    ]
  },
  {
    id: 'oilPainting',
    name: 'Oil Painting',
    icon: '🎨',
    fn: Filters.oilPainting,
    controls: [
      { id: 'intensity',    label: 'Brush Size',   min: 0.1, max: 1,   step: 0.05, default: 0.60 },
      { id: 'edgeStrength', label: 'Saturation',   min: 0.1, max: 1,   step: 0.05, default: 0.50 },
      { id: 'shading',      label: 'Depth',        min: 0,   max: 1,   step: 0.05, default: 0.50 },
    ]
  },
  {
    id: 'cartoon',
    name: 'Cartoon',
    icon: '🎭',
    fn: Filters.cartoon,
    controls: [
      { id: 'intensity',    label: 'Smoothness',   min: 0.1, max: 1,   step: 0.05, default: 0.60 },
      { id: 'edgeStrength', label: 'Bold Edges',   min: 0.1, max: 1,   step: 0.05, default: 0.80 },
      { id: 'shading',      label: 'Contrast',     min: 0,   max: 1,   step: 0.05, default: 0.50 },
    ]
  },
  {
    id: 'coloredPencil',
    name: 'Colored Pencil',
    icon: '🖍️',
    fn: Filters.coloredPencil,
    controls: [
      { id: 'intensity',    label: 'Sketch Depth', min: 0.1, max: 1,   step: 0.05, default: 0.65 },
      { id: 'edgeStrength', label: 'Line Strength',min: 0.1, max: 1,   step: 0.05, default: 0.60 },
      { id: 'colorPreservation', label: 'Color',   min: 0,   max: 1,   step: 0.05, default: 0.60 },
    ]
  },
  {
    id: 'technicalLineArt',
    name: 'Technical Line Art',
    icon: '📐',
    fn: Filters.technicalLineArt,
    controls: [
      { id: 'intensity',    label: 'Sharpness',    min: 0.1, max: 1,   step: 0.05, default: 0.70 },
      { id: 'edgeStrength', label: 'Line Precision',min: 0.1, max: 1,  step: 0.05, default: 0.90 },
      { id: 'shading',      label: 'Crosshatch',   min: 0,   max: 1,   step: 0.05, default: 0.20 },
    ]
  }
];

// Export for use in app.js
if (typeof module !== 'undefined') module.exports = { Filters, STYLES };
