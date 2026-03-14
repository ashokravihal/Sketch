# ✦ Sketch Studio

**Artistic Photo-to-Sketch Converter — 100% Client-Side, Privacy-First**

A production-quality web application that converts photos into 8 distinct artistic styles entirely in your browser. No uploads, no servers, no tracking.

---

## Features

### 8 Artistic Styles
| Style | Algorithm | Description |
|-------|-----------|-------------|
| ✏️ Pencil Sketch | Grayscale + Color-Dodge | Classic graphite pencil look |
| 🖊️ Outline Sketch | Difference of Gaussians | Clean ink outline on white paper |
| 🪨 Charcoal | Sobel + Grain Texture | Smudged dark charcoal drawing |
| 🖋️ Ink Sketch | Threshold + Stippling | Bold ink strokes, clean lines |
| 🎨 Oil Painting | Histogram-based binning | Painterly oil color effects |
| 🎭 Cartoon | Bilateral + Quantization | Vibrant cartoon cel shading |
| 🖍️ Colored Pencil | Pencil × Color Blend | Color-preserving pencil texture |
| 📐 Technical Line Art | NMS Edge Detection | Precise engineering drawing look |

### Image Processing Techniques Used
- Gaussian Blur (separable 1-D passes for performance)
- Bilateral Filtering (edge-preserving noise reduction)
- Sobel Edge Detection
- Non-Maximum Suppression (Canny-style thinning)
- Color-Dodge Blending
- Difference of Gaussians (DoG)
- Oil Painting Histogram Algorithm
- Color Quantization
- Grain/Texture Simulation
- Unsharp Masking

### UI Features
- Drag-and-drop or file picker upload
- Before/After slider comparison
- Adjustable controls per style (3 parameters each)
- Gallery view of all 8 styles
- Individual or batch download (PNG or JPEG)
- Auto-resize for large images (max 1800px)
- Keyboard shortcuts (1-8 to select styles, Enter to apply)
- Dark mode only (intentional)

---

## How to Use

1. Open `index.html` in any modern browser (Chrome, Firefox, Safari, Edge)
2. Drag & drop or click to upload a JPG, PNG, or WEBP image
3. Select a style from the sidebar
4. Adjust controls as desired
5. Click **Apply Style** (or press Enter)
6. Use the slider to compare before/after
7. Download the result (PNG or JPEG)
8. Switch to **All Styles** tab to see all 8 rendered simultaneously

### Keyboard Shortcuts
- `1`–`8` — Select style by number
- `Enter` — Apply selected style

---

## Privacy

- **No network requests** — zero external calls after initial font load
- **No backend** — all processing in browser via Canvas API
- **No storage** — nothing written to localStorage or cookies
- **No analytics** — no tracking of any kind

---

## Project Structure

```
image-sketch-studio/
├── index.html   — HTML structure
├── style.css    — Dark UI, DM Mono + Fraunces fonts
├── filters.js   — All 8 filter algorithms + style registry
├── app.js       — Application logic, UI coordination
└── README.md    — This file
```

---

## Technical Notes

- Images larger than 1800px are auto-resized before processing to keep performance acceptable
- Oil painting and bilateral filter are the most computationally intensive — may take 2–5 seconds on large images
- Gallery renders all 8 styles in the background sequentially using default settings
- The compare slider uses CSS `clip-path` for smooth 60fps dragging

---

## Browser Requirements

Any modern browser with Canvas 2D API support:
- Chrome 80+
- Firefox 75+
- Safari 13.1+
- Edge 80+
