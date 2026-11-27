const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

// A, B, ... Z, AA, AB ...
export function colLabel(i) {
  let n = i + 1
  let s = ''
  while (n > 0) {
    const m = (n - 1) % 26
    s = String.fromCharCode(65 + m) + s
    n = Math.floor((n - 1) / 26)
  }
  return s
}

const MAX_LINES = 150

// Grid geometry in paper millimetres. `bx`/`by` are the cell boundaries
// including the paper edges, so the last cell may be narrower than the rest.
export function computeGrid(paperW, paperH, g) {
  let cellW
  let cellH
  if (g.mode === 'size') {
    cellW = cellH = Math.max(2, g.cellMm)
  } else if (g.square) {
    cellW = cellH = paperW / Math.max(1, g.cols)
  } else {
    cellW = paperW / Math.max(1, g.cols)
    cellH = paperH / Math.max(1, g.rows)
  }
  const bx = [0]
  const by = [0]
  for (let k = 1; k * cellW < paperW - 0.01 && k < MAX_LINES; k++) bx.push(k * cellW)
  for (let k = 1; k * cellH < paperH - 0.01 && k < MAX_LINES; k++) by.push(k * cellH)
  bx.push(paperW)
  by.push(paperH)
  return { cellW, cellH, bx, by, cols: bx.length - 1, rows: by.length - 1 }
}

const dims = (src) => ({ w: src.naturalWidth || src.width, h: src.naturalHeight || src.height })

// Where the reference image sits on the paper. "fill" covers the whole sheet
// (cropping the overflow, adjustable with zoom and pan); "fit" shows it whole.
export function placement(W, H, src, fit, zoom, pan) {
  const { w: iw, h: ih } = dims(src)
  const s = fit === 'fill' ? Math.max(W / iw, H / ih) * zoom : Math.min(W / iw, H / ih)
  const w = iw * s
  const h = ih * s
  const rx = Math.max(0, (w - W) / 2)
  const ry = Math.max(0, (h - H) / 2)
  const cx = W / 2 + (fit === 'fill' ? pan.x * rx : 0)
  const cy = H / 2 + (fit === 'fill' ? pan.y * ry : 0)
  return { x: cx - w / 2, y: cy - h / 2, w, h, rx, ry }
}

// ── Image adjustments (done per pixel so it also works where ctx.filter doesn't) ──
const adjustCache = new WeakMap()

export function adjustImage(img, { gray, contrast, brightness }, maxSide) {
  if (!gray && contrast === 100 && brightness === 100) return img
  const key = `${gray}|${contrast}|${brightness}|${maxSide}`
  const cached = adjustCache.get(img)
  if (cached && cached.key === key) return cached.canvas

  const { w: iw, h: ih } = dims(img)
  const k = Math.min(1, maxSide / Math.max(iw, ih))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(iw * k))
  canvas.height = Math.max(1, Math.round(ih * k))
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
  const px = data.data
  const b = brightness / 100
  const c = contrast / 100
  for (let i = 0; i < px.length; i += 4) {
    let r = px[i]
    let g2 = px[i + 1]
    let bl = px[i + 2]
    if (gray) {
      r = g2 = bl = 0.299 * r + 0.587 * g2 + 0.114 * bl
    }
    px[i] = clamp((r * b - 128) * c + 128, 0, 255)
    px[i + 1] = clamp((g2 * b - 128) * c + 128, 0, 255)
    px[i + 2] = clamp((bl * b - 128) * c + 128, 0, 255)
  }
  ctx.putImageData(data, 0, 0)
  adjustCache.set(img, { key, canvas })
  return canvas
}

function luminance(hex) {
  const v = hex.replace('#', '')
  const r = parseInt(v.slice(0, 2), 16) / 255
  const g = parseInt(v.slice(2, 4), 16) / 255
  const b = parseInt(v.slice(4, 6), 16) / 255
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const THICKNESS = { thin: 1, medium: 2, thick: 3.5 }

// Draws the reference image and grid onto `ctx` at W x H pixels (the paper).
// Everything scales with the canvas, so the same call serves the on-screen
// preview and the high-resolution exports.
export function renderGrid(ctx, W, H, o) {
  const sc = Math.max(W / 1000, 0.6)
  ctx.save()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)

  if (o.image) {
    const p = placement(W, H, o.image, o.fit, o.zoom, o.pan)
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(o.image, p.x, p.y, p.w, p.h)
  }

  const g = computeGrid(o.paperW, o.paperH, o.grid)
  const kx = W / o.paperW
  const ky = H / o.paperH
  const bx = g.bx.map((v) => v * kx)
  const by = g.by.map((v) => v * ky)

  const { color, opacity, thickness, halo } = o.style
  const lw = (THICKNESS[thickness] || 2) * sc
  const haloColor = luminance(color) > 0.5 ? '#000000' : '#ffffff'

  const stroke = (x1, y1, x2, y2, alpha, width) => {
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    if (halo) {
      ctx.globalAlpha = alpha * 0.5
      ctx.strokeStyle = haloColor
      ctx.lineWidth = width * 2.6
      ctx.stroke()
    }
    ctx.globalAlpha = alpha
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.stroke()
  }

  ctx.lineCap = 'butt'
  const extras = o.extras
  if (extras.subdivide) {
    for (let i = 0; i < bx.length - 1; i++) {
      const m = (bx[i] + bx[i + 1]) / 2
      stroke(m, 0, m, H, opacity * 0.5, lw * 0.6)
    }
    for (let j = 0; j < by.length - 1; j++) {
      const m = (by[j] + by[j + 1]) / 2
      stroke(0, m, W, m, opacity * 0.5, lw * 0.6)
    }
  }
  if (extras.diagonals) {
    stroke(0, 0, W, H, opacity * 0.6, lw * 0.8)
    stroke(W, 0, 0, H, opacity * 0.6, lw * 0.8)
  }
  if (extras.center) {
    stroke(W / 2, 0, W / 2, H, opacity * 0.7, lw * 0.8)
    stroke(0, H / 2, W, H / 2, opacity * 0.7, lw * 0.8)
  }
  for (let i = 1; i < bx.length - 1; i++) stroke(bx[i], 0, bx[i], H, opacity, lw)
  for (let j = 1; j < by.length - 1; j++) stroke(0, by[j], W, by[j], opacity, lw)

  // Paper edge, inset so the full line stays visible.
  const e = lw / 2
  stroke(e, e, W - e, e, opacity, lw)
  stroke(e, H - e, W - e, H - e, opacity, lw)
  stroke(e, e, e, H - e, opacity, lw)
  stroke(W - e, e, W - e, H - e, opacity, lw)

  if (o.labels !== 'off') drawLabels(ctx, bx, by, W, H, o.labels, color, sc)
  ctx.restore()
}

function drawLabels(ctx, bx, by, W, H, mode, color, sc) {
  const cellW = Math.max(...bx.slice(1).map((v, i) => v - bx[i]))
  const cellH = Math.max(...by.slice(1).map((v, j) => v - by[j]))
  const fs = clamp(Math.min(cellW, cellH) * 0.26, 11 * sc, 44 * sc)
  const pad = fs * 0.32
  const badgeFill = color
  const textFill = luminance(color) > 0.5 ? '#111111' : '#ffffff'
  ctx.font = `700 ${fs}px Figtree, system-ui, sans-serif`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'

  const badge = (text, cx, cy, align = 'center') => {
    const tw = ctx.measureText(text).width
    const bw = tw + pad * 2
    const bh = fs + pad
    let x = cx - bw / 2
    if (align === 'left') x = cx
    const y = cy - bh / 2
    ctx.globalAlpha = 0.85
    ctx.fillStyle = badgeFill
    ctx.beginPath()
    ctx.roundRect(x, y, bw, bh, bh / 2)
    ctx.fill()
    ctx.globalAlpha = 1
    ctx.fillStyle = textFill
    ctx.fillText(text, x + bw / 2, cy + fs * 0.04)
  }

  if (mode === 'edges') {
    for (let i = 0; i < bx.length - 1; i++) badge(colLabel(i), (bx[i] + bx[i + 1]) / 2, fs * 0.9)
    for (let j = 0; j < by.length - 1; j++) badge(String(j + 1), fs * 0.95, (by[j] + by[j + 1]) / 2)
  } else if (mode === 'cells') {
    for (let j = 0; j < by.length - 1; j++) {
      for (let i = 0; i < bx.length - 1; i++) {
        badge(`${colLabel(i)}${j + 1}`, bx[i] + fs * 0.35, by[j] + fs * 0.95, 'left')
      }
    }
  }
}

// Full-resolution render for downloads: `dpi` dots per inch of the chosen paper,
// capped so very large sheets don't exceed what browsers can allocate.
export function renderExportCanvas(o, dpi, adjust) {
  const MAX_SIDE = 6000
  let w = Math.round((o.paperW / 25.4) * dpi)
  let h = Math.round((o.paperH / 25.4) * dpi)
  const k = Math.min(1, MAX_SIDE / Math.max(w, h))
  w = Math.max(1, Math.round(w * k))
  h = Math.max(1, Math.round(h * k))
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const image = o.sourceImage ? adjustImage(o.sourceImage, adjust, 4000) : null
  renderGrid(canvas.getContext('2d'), w, h, { ...o, image })
  return canvas
}
