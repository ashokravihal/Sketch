/**
 * SKETCH STUDIO — APPLICATION CONTROLLER
 * Coordinates UI, image loading, processing dispatch, and download.
 */

/* ═══════════════════════════════════════════════════════════
   STATE
═══════════════════════════════════════════════════════════ */
const App = {
  originalImageData: null,  // raw ImageData from upload
  originalDataURL:   null,  // data-url for display
  currentStyleId:    'pencilSketch',
  currentOpts:       {},
  resultCache:       {},    // { styleId: ImageData }
  isProcessing:      false,
  maxSize:           1800,  // max dimension for processing
};

/* ═══════════════════════════════════════════════════════════
   ELEMENT REFS
═══════════════════════════════════════════════════════════ */
const el = {
  dropZone:           document.getElementById('dropZone'),
  fileInput:          document.getElementById('fileInput'),
  uploadSection:      document.getElementById('uploadSection'),
  studioSection:      document.getElementById('studioSection'),
  btnChangeImage:     document.getElementById('btnChangeImage'),
  btnApply:           document.getElementById('btnApply'),
  styleList:          document.getElementById('styleList'),
  controlsList:       document.getElementById('controlsList'),
  viewTabs:           document.getElementById('viewTabs'),
  viewCompare:        document.getElementById('viewCompare'),
  viewOriginal:       document.getElementById('viewOriginal'),
  viewResult:         document.getElementById('viewResult'),
  viewGallery:        document.getElementById('viewGallery'),
  canvasOriginal:     document.getElementById('canvasOriginal'),
  canvasResult:       document.getElementById('canvasResult'),
  canvasOriginalView: document.getElementById('canvasOriginalView'),
  canvasResultView:   document.getElementById('canvasResultView'),
  canvasWork:         document.getElementById('canvasWork'),
  compareWrap:        document.getElementById('compareWrap'),
  compareEmpty:       document.getElementById('compareEmpty'),
  compareSliderWrap:  document.getElementById('compareSliderWrap'),
  compareDivider:     document.getElementById('compareDivider'),
  resultLabel:        document.getElementById('resultLabel'),
  resultEmpty:        document.getElementById('resultEmpty'),
  galleryGrid:        document.getElementById('galleryGrid'),
  processingOverlay:  document.getElementById('processingOverlay'),
  processingLabel:    document.getElementById('processingLabel'),
  progressFill:       document.getElementById('progressFill'),
  downloadBar:        document.getElementById('downloadBar'),
  downloadStyleName:  document.getElementById('downloadStyleName'),
  btnDownloadCurrent: document.getElementById('btnDownloadCurrent'),
  btnDownloadAll:     document.getElementById('btnDownloadAll'),
  selectFormat:       document.getElementById('selectFormat'),
  toast:              document.getElementById('toast'),
};

/* ═══════════════════════════════════════════════════════════
   INIT
═══════════════════════════════════════════════════════════ */
function init() {
  buildStyleList();
  bindEvents();
  selectStyle(STYLES[0].id);
}

/* ═══════════════════════════════════════════════════════════
   BUILD STYLE LIST
═══════════════════════════════════════════════════════════ */
function buildStyleList() {
  el.styleList.innerHTML = '';
  STYLES.forEach(style => {
    const btn = document.createElement('button');
    btn.className = 'style-item';
    btn.dataset.id = style.id;
    btn.innerHTML = `
      <span class="style-icon">${style.icon}</span>
      <span>${style.name}</span>
    `;
    btn.addEventListener('click', () => selectStyle(style.id));
    el.styleList.appendChild(btn);
  });
}

/* ═══════════════════════════════════════════════════════════
   SELECT STYLE
═══════════════════════════════════════════════════════════ */
function selectStyle(id) {
  App.currentStyleId = id;
  App.currentOpts = {};

  // Update active state in list
  el.styleList.querySelectorAll('.style-item').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.id === id);
  });

  // Build controls
  const style = STYLES.find(s => s.id === id);
  if (!style) return;
  buildControls(style);
}

/* ═══════════════════════════════════════════════════════════
   BUILD CONTROLS
═══════════════════════════════════════════════════════════ */
function buildControls(style) {
  el.controlsList.innerHTML = '';
  style.controls.forEach(ctrl => {
    App.currentOpts[ctrl.id] = ctrl.default;

    const row = document.createElement('div');
    row.className = 'control-row';

    const top = document.createElement('div');
    top.className = 'control-top';
    top.innerHTML = `
      <span class="control-name">${ctrl.label}</span>
      <span class="control-val" id="val-${ctrl.id}">${Math.round(ctrl.default * 100)}%</span>
    `;

    const range = document.createElement('input');
    range.type  = 'range';
    range.min   = ctrl.min;
    range.max   = ctrl.max;
    range.step  = ctrl.step;
    range.value = ctrl.default;

    range.addEventListener('input', () => {
      const v = parseFloat(range.value);
      App.currentOpts[ctrl.id] = v;
      document.getElementById(`val-${ctrl.id}`).textContent = Math.round(v * 100) + '%';
    });

    row.appendChild(top);
    row.appendChild(range);
    el.controlsList.appendChild(row);
  });
}

/* ═══════════════════════════════════════════════════════════
   EVENT BINDINGS
═══════════════════════════════════════════════════════════ */
function bindEvents() {
  // Drag & drop
  el.dropZone.addEventListener('dragover', e => {
    e.preventDefault();
    el.dropZone.classList.add('drag-over');
  });
  el.dropZone.addEventListener('dragleave', () => {
    el.dropZone.classList.remove('drag-over');
  });
  el.dropZone.addEventListener('drop', e => {
    e.preventDefault();
    el.dropZone.classList.remove('drag-over');
    const file = e.dataTransfer.files[0];
    if (file) loadImageFile(file);
  });

  el.fileInput.addEventListener('change', () => {
    if (el.fileInput.files[0]) loadImageFile(el.fileInput.files[0]);
  });

  el.btnChangeImage.addEventListener('click', resetToUpload);

  el.btnApply.addEventListener('click', applyCurrentStyle);

  // View tabs
  el.viewTabs.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => switchView(tab.dataset.view));
  });

  // Compare slider
  initCompareSlider();

  // Downloads
  el.btnDownloadCurrent.addEventListener('click', downloadCurrent);
  el.btnDownloadAll.addEventListener('click', downloadAll);
}

/* ═══════════════════════════════════════════════════════════
   IMAGE LOADING
═══════════════════════════════════════════════════════════ */
function loadImageFile(file) {
  if (!file.type.match(/image\/(jpeg|png|webp)/)) {
    showToast('Please upload a JPG, PNG, or WEBP image.');
    return;
  }

  const reader = new FileReader();
  reader.onload = e => {
    const img = new Image();
    img.onload = () => {
      // Auto-resize if too large
      let { width, height } = img;
      if (width > App.maxSize || height > App.maxSize) {
        const ratio = Math.min(App.maxSize / width, App.maxSize / height);
        width  = Math.round(width  * ratio);
        height = Math.round(height * ratio);
      }

      const wc = el.canvasWork;
      wc.width = width; wc.height = height;
      const ctx = wc.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      App.originalImageData = ctx.getImageData(0, 0, width, height);
      App.originalDataURL   = wc.toDataURL();
      App.resultCache       = {};

      drawOriginalPreviews();
      buildGalleryCards();
      showStudio();
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

/* ═══════════════════════════════════════════════════════════
   DRAW ORIGINAL PREVIEWS
═══════════════════════════════════════════════════════════ */
function drawOriginalPreviews() {
  const { width: w, height: h } = App.originalImageData;
  const img = new Image();
  img.src = App.originalDataURL;
  img.onload = () => {
    // Compare left side
    el.canvasOriginal.width  = w;
    el.canvasOriginal.height = h;
    el.canvasOriginal.getContext('2d').drawImage(img, 0, 0);

    // Also set result canvas dimensions
    el.canvasResult.width  = w;
    el.canvasResult.height = h;

    // Single view
    el.canvasOriginalView.width  = w;
    el.canvasOriginalView.height = h;
    el.canvasOriginalView.getContext('2d').drawImage(img, 0, 0);
  };
}

/* ═══════════════════════════════════════════════════════════
   SHOW / HIDE STUDIO
═══════════════════════════════════════════════════════════ */
function showStudio() {
  el.uploadSection.classList.add('hidden');
  el.studioSection.classList.remove('hidden');
  el.compareWrap.classList.remove('visible');
  el.compareEmpty.style.display = 'block';
  el.resultEmpty.style.display  = 'block';
  el.canvasResultView.style.display = 'none';
  el.btnDownloadCurrent.disabled = true;
  el.btnDownloadAll.disabled     = true;
  el.downloadStyleName.textContent = '–';
  switchView('compare');
}

function resetToUpload() {
  el.studioSection.classList.add('hidden');
  el.uploadSection.classList.remove('hidden');
  el.fileInput.value = '';
  App.originalImageData = null;
  App.resultCache = {};
}

/* ═══════════════════════════════════════════════════════════
   VIEW SWITCHING
═══════════════════════════════════════════════════════════ */
function switchView(viewId) {
  el.viewTabs.querySelectorAll('.tab').forEach(t => {
    t.classList.toggle('active', t.dataset.view === viewId);
  });
  [el.viewCompare, el.viewOriginal, el.viewResult, el.viewGallery].forEach(p => {
    p.classList.remove('active');
  });
  const pane = document.getElementById('view' + viewId.charAt(0).toUpperCase() + viewId.slice(1));
  if (pane) pane.classList.add('active');
}

/* ═══════════════════════════════════════════════════════════
   APPLY STYLE
═══════════════════════════════════════════════════════════ */
async function applyCurrentStyle() {
  if (!App.originalImageData || App.isProcessing) return;

  const styleId = App.currentStyleId;
  const style   = STYLES.find(s => s.id === styleId);
  if (!style) return;

  const opts = { ...App.currentOpts };
  const cacheKey = styleId + JSON.stringify(opts);

  showProcessing(`Rendering ${style.name}…`, 0);

  try {
    let resultData;
    if (App.resultCache[cacheKey]) {
      resultData = App.resultCache[cacheKey];
      setProgress(100);
    } else {
      // Run filter asynchronously via chunked processing
      resultData = await runFilterAsync(style.fn, App.originalImageData, opts);
      App.resultCache[cacheKey] = resultData;
    }

    // Draw to compare canvases
    putImageDataToCanvas(el.canvasResult, resultData);

    // Draw to single result view
    putImageDataToCanvas(el.canvasResultView, resultData);
    el.canvasResultView.style.display = 'block';
    el.resultEmpty.style.display = 'none';

    // Show compare
    el.compareWrap.classList.add('visible');
    el.compareEmpty.style.display = 'none';
    setComparePercent(50);

    // Update download bar
    el.resultLabel.textContent = style.name;
    el.downloadStyleName.textContent = style.name;
    el.btnDownloadCurrent.disabled = false;
    el.btnDownloadAll.disabled     = false;

    // Update gallery card if exists
    updateGalleryCard(styleId, resultData);

    hideProcessing();
    showToast(`${style.name} applied ✓`);
  } catch (err) {
    hideProcessing();
    showToast('Processing failed. Try a smaller image.');
    console.error(err);
  }
}

/* ═══════════════════════════════════════════════════════════
   ASYNC FILTER RUNNER (chunked to avoid UI freeze)
═══════════════════════════════════════════════════════════ */
function runFilterAsync(fn, imageData, opts) {
  return new Promise((resolve, reject) => {
    try {
      // Copy imageData to avoid mutation
      const copy = new ImageData(
        new Uint8ClampedArray(imageData.data),
        imageData.width,
        imageData.height
      );

      // Schedule on next tick so UI can update
      setTimeout(() => {
        try {
          setProgress(20);
          const result = fn(copy, opts);
          setProgress(90);
          resolve(result);
        } catch (e) { reject(e); }
      }, 30);
    } catch (e) { reject(e); }
  });
}

/* ═══════════════════════════════════════════════════════════
   GALLERY
═══════════════════════════════════════════════════════════ */
function buildGalleryCards() {
  el.galleryGrid.innerHTML = '';
  STYLES.forEach((style, idx) => {
    const card = document.createElement('div');
    card.className = 'gallery-card';
    card.id = `gallery-card-${style.id}`;
    card.style.animationDelay = `${idx * 0.04}s`;

    const canvas = document.createElement('canvas');
    canvas.id = `gallery-canvas-${style.id}`;
    canvas.title = style.name;

    // Draw thumbnail of original
    const { width: w, height: h } = App.originalImageData;
    const aspect = w / h;
    const thumbW = 200, thumbH = Math.round(200 / aspect);
    canvas.width  = thumbW;
    canvas.height = thumbH;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.src = App.originalDataURL;
    img.onload = () => ctx.drawImage(img, 0, 0, thumbW, thumbH);

    // Spinner overlay (initially shown)
    const spinOverlay = document.createElement('div');
    spinOverlay.className = 'gallery-card-spinner';
    spinOverlay.id = `gallery-spin-${style.id}`;
    spinOverlay.innerHTML = '<div class="spinner"></div>';

    const info = document.createElement('div');
    info.className = 'gallery-card-info';
    info.innerHTML = `
      <span class="gallery-card-name">${style.icon} ${style.name}</span>
      <button class="gallery-card-dl" title="Download" id="gallery-dl-${style.id}" disabled>
        <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
          <path d="M5.5 1v6M2.5 5l3 3 3-3M1 9.5h9" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/>
        </svg>
      </button>
    `;

    card.appendChild(canvas);
    card.appendChild(spinOverlay);
    card.appendChild(info);
    el.galleryGrid.appendChild(card);

    // Render gallery card in background with default opts
    setTimeout(() => renderGalleryCard(style), idx * 120);
  });
}

async function renderGalleryCard(style) {
  try {
    const opts = {};
    style.controls.forEach(c => { opts[c.id] = c.default; });
    const result = await runFilterAsync(style.fn, App.originalImageData, opts);

    const canvas = document.getElementById(`gallery-canvas-${style.id}`);
    if (!canvas) return;

    const { width: w, height: h } = App.originalImageData;
    const aspect = w / h;
    const thumbW = canvas.width;
    const thumbH = Math.round(thumbW / aspect);
    canvas.height = thumbH;

    // Scale result to thumbnail
    const tmpCanvas = document.createElement('canvas');
    tmpCanvas.width = w; tmpCanvas.height = h;
    tmpCanvas.getContext('2d').putImageData(result, 0, 0);

    const ctx = canvas.getContext('2d');
    ctx.drawImage(tmpCanvas, 0, 0, thumbW, thumbH);

    // Store full-res result for download
    App.resultCache[`${style.id}_gallery`] = result;

    // Remove spinner
    const spinner = document.getElementById(`gallery-spin-${style.id}`);
    if (spinner) spinner.remove();

    // Enable download button
    const dlBtn = document.getElementById(`gallery-dl-${style.id}`);
    if (dlBtn) {
      dlBtn.disabled = false;
      dlBtn.addEventListener('click', () => downloadStyle(style, result));
    }

    // Enable batch button
    el.btnDownloadAll.disabled = false;

  } catch (e) {
    console.warn('Gallery render failed for', style.id, e);
    const spinner = document.getElementById(`gallery-spin-${style.id}`);
    if (spinner) spinner.innerHTML = '<span style="font-size:10px;color:#c06060">Error</span>';
  }
}

function updateGalleryCard(styleId, resultData) {
  const canvas = document.getElementById(`gallery-canvas-${styleId}`);
  if (!canvas) return;
  const { width: w, height: h } = App.originalImageData;
  const aspect = w / h;
  const thumbW = canvas.width;
  const thumbH = Math.round(thumbW / aspect);
  canvas.height = thumbH;

  const tmp = document.createElement('canvas');
  tmp.width = w; tmp.height = h;
  tmp.getContext('2d').putImageData(resultData, 0, 0);

  canvas.getContext('2d').drawImage(tmp, 0, 0, thumbW, thumbH);
  App.resultCache[`${styleId}_gallery`] = resultData;
}

/* ═══════════════════════════════════════════════════════════
   COMPARE SLIDER
═══════════════════════════════════════════════════════════ */
function initCompareSlider() {
  let dragging = false;

  function setFromEvent(e) {
    const rect = el.compareWrap.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const pct = clampNum((clientX - rect.left) / rect.width * 100, 5, 95);
    setComparePercent(pct);
  }

  el.compareWrap.addEventListener('mousedown', e => { dragging = true; setFromEvent(e); });
  document.addEventListener('mousemove', e => { if (dragging) setFromEvent(e); });
  document.addEventListener('mouseup', () => { dragging = false; });

  el.compareWrap.addEventListener('touchstart', e => { dragging = true; setFromEvent(e); }, { passive: true });
  document.addEventListener('touchmove', e => { if (dragging) setFromEvent(e); }, { passive: true });
  document.addEventListener('touchend', () => { dragging = false; });
}

function setComparePercent(pct) {
  const w = el.canvasOriginal.offsetWidth || el.canvasOriginal.width;
  const px = (pct / 100);
  el.compareSliderWrap.style.width = `${pct}%`;
  el.compareDivider.style.left = `calc(${pct}% - 1px)`;
}

function clampNum(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/* ═══════════════════════════════════════════════════════════
   CANVAS HELPER
═══════════════════════════════════════════════════════════ */
function putImageDataToCanvas(canvas, imageData) {
  canvas.width  = imageData.width;
  canvas.height = imageData.height;
  canvas.getContext('2d').putImageData(imageData, 0, 0);
}

function canvasToDataURL(canvas, format = 'png') {
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const q    = format === 'jpeg' ? 0.92 : undefined;
  return canvas.toDataURL(mime, q);
}

/* ═══════════════════════════════════════════════════════════
   PROCESSING UI
═══════════════════════════════════════════════════════════ */
function showProcessing(label, progress) {
  App.isProcessing = true;
  el.processingOverlay.classList.remove('hidden');
  el.processingLabel.textContent = label;
  setProgress(progress);
}

function hideProcessing() {
  App.isProcessing = false;
  el.processingOverlay.classList.add('hidden');
  setProgress(0);
}

function setProgress(v) {
  el.progressFill.style.width = `${v}%`;
}

/* ═══════════════════════════════════════════════════════════
   DOWNLOAD
═══════════════════════════════════════════════════════════ */
function downloadCurrent() {
  const fmt = el.selectFormat.value;
  const url = canvasToDataURL(el.canvasResult, fmt);
  if (!url || url === 'data:,') { showToast('Apply a style first.'); return; }
  const style = STYLES.find(s => s.id === App.currentStyleId);
  triggerDownload(url, `${style ? style.name.replace(/\s/g, '-') : 'sketch'}.${fmt}`);
}

async function downloadAll() {
  const fmt = el.selectFormat.value;
  showToast('Preparing all styles…');

  // Collect all rendered styles
  const toDownload = [];
  for (const style of STYLES) {
    const cached = App.resultCache[`${style.id}_gallery`];
    if (cached) {
      const tmp = document.createElement('canvas');
      tmp.width = cached.width; tmp.height = cached.height;
      tmp.getContext('2d').putImageData(cached, 0, 0);
      toDownload.push({ style, url: canvasToDataURL(tmp, fmt) });
    }
  }

  if (toDownload.length === 0) { showToast('No styles rendered yet.'); return; }

  // Sequential download with slight delays
  for (let i = 0; i < toDownload.length; i++) {
    const { style, url } = toDownload[i];
    setTimeout(() => {
      triggerDownload(url, `sketch-${style.name.replace(/\s/g, '-').toLowerCase()}.${fmt}`);
    }, i * 400);
  }

  showToast(`Downloading ${toDownload.length} styles…`);
}

function downloadStyle(style, resultData) {
  const fmt = el.selectFormat.value;
  const tmp = document.createElement('canvas');
  tmp.width = resultData.width; tmp.height = resultData.height;
  tmp.getContext('2d').putImageData(resultData, 0, 0);
  triggerDownload(canvasToDataURL(tmp, fmt), `${style.name.replace(/\s/g, '-').toLowerCase()}.${fmt}`);
}

function triggerDownload(dataURL, filename) {
  const a  = document.createElement('a');
  a.href   = dataURL;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/* ═══════════════════════════════════════════════════════════
   TOAST
═══════════════════════════════════════════════════════════ */
let toastTimer;
function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.remove('hidden');
  requestAnimationFrame(() => el.toast.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.toast.classList.remove('show');
    setTimeout(() => el.toast.classList.add('hidden'), 220);
  }, 2800);
}

/* ═══════════════════════════════════════════════════════════
   KEYBOARD SHORTCUTS
═══════════════════════════════════════════════════════════ */
document.addEventListener('keydown', e => {
  if (!App.originalImageData) return;
  if (e.key === 'Enter' && !e.repeat) applyCurrentStyle();
  if (e.key >= '1' && e.key <= '8') {
    const idx = parseInt(e.key) - 1;
    if (STYLES[idx]) selectStyle(STYLES[idx].id);
  }
});

/* ═══════════════════════════════════════════════════════════
   BOOT
═══════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', init);
