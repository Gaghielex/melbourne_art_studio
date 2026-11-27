import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { BrandLockup } from './BrandLockup.jsx'
import { ColorPicker } from './ColorPicker.jsx'
import { ToolsButton } from './ToolDrawer.jsx'
import { ZoomStage } from './ZoomStage.jsx'
import { buildPdf } from './gridTool/pdf.js'
import {
  CELL_PRESETS_CM,
  COUNT_PRESETS,
  PAPER_PRESETS,
  UNITS,
  fmt,
  fromMm,
  toMm,
} from './gridTool/paper.js'
import { adjustImage, computeGrid, placement, renderExportCanvas, renderGrid } from './gridTool/render.js'
import { useTheme } from './theme.js'

const CATEGORIES = [
  { key: 'image', label: 'Image', icon: 'fa-image' },
  { key: 'paper', label: 'Paper', icon: 'fa-ruler-combined' },
  { key: 'grid', label: 'Grid', icon: 'fa-table-cells' },
  { key: 'style', label: 'Style', icon: 'fa-palette' },
  { key: 'export', label: 'Export', icon: 'fa-download' },
]

const LINE_COLORS = [
  { hex: '#ffffff', label: 'White' },
  { hex: '#111111', label: 'Black' },
  { hex: '#ff2d55', label: 'Red' },
  { hex: '#00c2ff', label: 'Cyan' },
  { hex: '#ffd60a', label: 'Yellow' },
]

const PREVIEW_LONG_SIDE = 1800

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v))

function download(blob, name) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

function Segmented({ value, options, onChange, label }) {
  return (
    <div className="chip-row" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          className={'chip' + (value === o.key ? ' selected' : '')}
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

function Toggle({ on, onChange, children }) {
  return (
    <button type="button" className={'chip' + (on ? ' selected' : '')} aria-pressed={on} onClick={() => onChange(!on)}>
      {children}
    </button>
  )
}

function NumberField({ label, value, onChange, min, max, step = 'any', suffix }) {
  return (
    <label className="num-field">
      <span>{label}</span>
      <span className="num-wrap">
        <input
          className="num-input"
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {suffix && <span className="num-suffix">{suffix}</span>}
      </span>
    </label>
  )
}

export default function GridTool({ onOpenTools }) {
  const [theme, setTheme] = useTheme()
  const fileInputRef = useRef(null)
  const canvasRef = useRef(null)
  const dragRef = useRef(null)
  const rafRef = useRef(0)

  const [category, setCategory] = useState('image')
  const [panelOpen, setPanelOpen] = useState(true)

  // Reference image
  const [image, setImage] = useState(null) // { el, url, name }
  const [fit, setFit] = useState('fill')
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [gray, setGray] = useState(false)
  const [contrast, setContrast] = useState(100)
  const [brightness, setBrightness] = useState(100)

  // Paper
  const [paperKey, setPaperKey] = useState('a4')
  const [orientation, setOrientation] = useState('portrait')
  const [unit, setUnit] = useState('cm')
  const [customMm, setCustomMm] = useState({ w: 250, h: 350 })

  // Grid
  const [gridMode, setGridMode] = useState('count')
  const [cols, setCols] = useState(4)
  const [rows, setRows] = useState(4)
  const [square, setSquare] = useState(false)
  const [cellMm, setCellMm] = useState(20)
  const [subdivide, setSubdivide] = useState(false)
  const [diagonals, setDiagonals] = useState(false)
  const [center, setCenter] = useState(false)

  // Line style
  const [lineColor, setLineColor] = useState('#ffffff')
  const [customColor, setCustomColor] = useState('#8b5cf6')
  const [customSelected, setCustomSelected] = useState(false)
  const [opacity, setOpacity] = useState(85)
  const [thickness, setThickness] = useState('medium')
  const [halo, setHalo] = useState(true)
  const [labels, setLabels] = useState('edges')

  // Export
  const [dpi, setDpi] = useState(300)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')

  const paper = useMemo(() => {
    if (paperKey === 'custom') return { w: customMm.w, h: customMm.h }
    const preset = PAPER_PRESETS.find((p) => p.key === paperKey)
    const short = Math.min(preset.w, preset.h)
    const long = Math.max(preset.w, preset.h)
    return orientation === 'portrait' ? { w: short, h: long } : { w: long, h: short }
  }, [paperKey, orientation, customMm])

  const grid = useMemo(
    () => ({ mode: gridMode, cols, rows, square, cellMm }),
    [gridMode, cols, rows, square, cellMm],
  )
  const geometry = useMemo(() => computeGrid(paper.w, paper.h, grid), [paper, grid])

  // Slider drags re-adjust the image on every tick; deferring keeps them smooth.
  const adjust = useMemo(() => ({ gray, contrast, brightness }), [gray, contrast, brightness])
  const previewImage = useMemo(
    () => (image ? adjustImage(image.el, adjust, 1600) : null),
    [image, adjust],
  )

  const renderOptions = useMemo(
    () => ({
      paperW: paper.w,
      paperH: paper.h,
      fit,
      zoom,
      pan,
      grid,
      extras: { subdivide, diagonals, center },
      labels,
      style: { color: lineColor, opacity: opacity / 100, thickness, halo },
    }),
    [paper, fit, zoom, pan, grid, subdivide, diagonals, center, labels, lineColor, opacity, thickness, halo],
  )

  const canvasSize = useMemo(() => {
    const aspect = paper.w / paper.h
    return aspect >= 1
      ? { w: PREVIEW_LONG_SIDE, h: Math.round(PREVIEW_LONG_SIDE / aspect) }
      : { w: Math.round(PREVIEW_LONG_SIDE * aspect), h: PREVIEW_LONG_SIDE }
  }, [paper])

  // Repaint the preview whenever anything it shows changes.
  useEffect(() => {
    cancelAnimationFrame(rafRef.current)
    rafRef.current = requestAnimationFrame(() => {
      const canvas = canvasRef.current
      if (!canvas || !previewImage) return
      if (canvas.width !== canvasSize.w || canvas.height !== canvasSize.h) {
        canvas.width = canvasSize.w
        canvas.height = canvasSize.h
      }
      renderGrid(canvas.getContext('2d'), canvasSize.w, canvasSize.h, { ...renderOptions, image: previewImage })
    })
    return () => cancelAnimationFrame(rafRef.current)
  }, [previewImage, renderOptions, canvasSize, category, panelOpen])

  const loadFile = useCallback(
    (file) => {
      if (!file || !file.type.startsWith('image/')) return
      const url = URL.createObjectURL(file)
      const el = new Image()
      el.onload = () => {
        setImage((prev) => {
          if (prev) URL.revokeObjectURL(prev.url)
          return { el, url, name: file.name.replace(/\.[^.]+$/, '') }
        })
        setZoom(1)
        setPan({ x: 0, y: 0 })
        setNotice('')
      }
      el.onerror = () => {
        URL.revokeObjectURL(url)
        setNotice('That file could not be read as an image.')
      }
      el.src = url
    },
    [],
  )

  // Fill mode: drag the image to choose which part sits on the paper.
  const onPointerDown = (e) => {
    if (fit !== 'fill' || !image) return
    dragRef.current = { x: e.clientX, y: e.clientY, pan }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* synthetic pointer: dragging still works through dragRef */
    }
  }
  const onPointerMove = (e) => {
    const drag = dragRef.current
    const canvas = canvasRef.current
    if (!drag || !canvas || !previewImage) return
    const rect = canvas.getBoundingClientRect()
    const scale = canvas.width / rect.width
    const p = placement(canvas.width, canvas.height, previewImage, 'fill', zoom, drag.pan)
    const dx = (e.clientX - drag.x) * scale
    const dy = (e.clientY - drag.y) * scale
    setPan({
      x: p.rx > 0 ? clamp(drag.pan.x + dx / p.rx, -1, 1) : 0,
      y: p.ry > 0 ? clamp(drag.pan.y + dy / p.ry, -1, 1) : 0,
    })
  }
  const endDrag = () => {
    dragRef.current = null
  }

  const baseName = image ? `${image.name}-grid` : 'grid'
  const paperLabel =
    paperKey === 'custom'
      ? `${fmt(fromMm(paper.w, unit))}×${fmt(fromMm(paper.h, unit))}${unit}`
      : PAPER_PRESETS.find((p) => p.key === paperKey).label.replace(/ /g, '')

  const exportCanvas = () =>
    renderExportCanvas({ ...renderOptions, sourceImage: image.el }, dpi, adjust)

  const downloadPng = async () => {
    if (!image) return
    setBusy('png')
    setNotice('')
    await new Promise((r) => setTimeout(r, 30))
    try {
      const canvas = exportCanvas()
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
      if (!blob) throw new Error('encode')
      download(blob, `${baseName}-${paperLabel}.png`)
    } catch {
      setNotice('Could not create the image. Try a lower resolution.')
    }
    setBusy('')
  }

  const downloadPdf = async () => {
    if (!image) return
    setBusy('pdf')
    setNotice('')
    await new Promise((r) => setTimeout(r, 30))
    try {
      const blob = await buildPdf(exportCanvas(), paper.w, paper.h)
      download(blob, `${baseName}-${paperLabel}.pdf`)
    } catch {
      setNotice('Could not create the PDF. Try a lower resolution.')
    }
    setBusy('')
  }

  const selectCategory = (key) => {
    if (key === category) {
      setPanelOpen((open) => !open)
      return
    }
    setCategory(key)
    setPanelOpen(true)
  }

  const currentCategory = CATEGORIES.find((c) => c.key === category)
  const themeToggle = (
    <button
      className="theme-toggle"
      type="button"
      aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
      title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
      onClick={() => setTheme((current) => (current === 'light' ? 'dark' : 'light'))}
    >
      <i className={`fa-solid ${theme === 'light' ? 'fa-sun' : 'fa-moon'}`} aria-hidden="true" />
    </button>
  )

  const cellW = fromMm(geometry.cellW, unit)
  const cellH = fromMm(geometry.cellH, unit)
  const partial = gridMode === 'size' || square

  const uploadInput = (
    <input
      ref={fileInputRef}
      type="file"
      accept="image/*"
      onChange={(e) => {
        loadFile(e.target.files?.[0])
        e.target.value = ''
      }}
    />
  )

  return (
    <div className="editor grid-tool" data-stage="grid">
      {uploadInput}
      <header className="editor-top">
        <div className="header-left">
          <ToolsButton onClick={onOpenTools} />
          <BrandLockup theme={theme} />
        </div>
        <div className="editor-top-actions">
          {themeToggle}
          <button className="btn btn-primary" type="button" disabled={!image} onClick={() => selectCategory('export')}>
            <i className="fa-solid fa-download" aria-hidden="true" /> Export
          </button>
        </div>
      </header>

      <nav className="rail" aria-label="Grid tool categories">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            className={'rail-btn' + (category === c.key ? ' active' : '')}
            aria-pressed={category === c.key}
            onClick={() => selectCategory(c.key)}
          >
            <i className={`fa-solid ${c.icon}`} aria-hidden="true" />
            <span>{c.label}</span>
          </button>
        ))}
      </nav>

      <section className={'panel' + (panelOpen ? '' : ' collapsed')} aria-label={`${currentCategory.label} controls`}>
        <div className="panel-head">
          <span className="panel-title">{currentCategory.label}</span>
          <button
            className="panel-toggle"
            type="button"
            aria-label={panelOpen ? 'Collapse controls' : 'Expand controls'}
            onClick={() => setPanelOpen((open) => !open)}
          >
            <i className={`fa-solid ${panelOpen ? 'fa-chevron-down' : 'fa-chevron-up'}`} aria-hidden="true" />
          </button>
        </div>
        <div className="panel-body">
          {category === 'image' && (
            <>
              <div className="field">
                <label>Reference image</label>
                <div className="chip-row">
                  <button className="btn" type="button" onClick={() => fileInputRef.current?.click()}>
                    <i className="fa-solid fa-arrow-up-from-bracket" aria-hidden="true" />{' '}
                    {image ? 'Replace image' : 'Upload image'}
                  </button>
                </div>
                {image && <div className="field-note">{image.name}</div>}
              </div>
              <div className="field">
                <label>Fit to paper</label>
                <Segmented
                  label="Fit to paper"
                  value={fit}
                  onChange={setFit}
                  options={[
                    { key: 'fill', label: 'Fill (crop)' },
                    { key: 'fit', label: 'Fit (whole image)' },
                  ]}
                />
                <div className="field-note">
                  {fit === 'fill'
                    ? 'Drag the image to choose what sits on the paper.'
                    : 'The whole image, with white paper showing around it.'}
                </div>
              </div>
              {fit === 'fill' && (
                <div className="field">
                  <label>
                    Zoom <span className="value">{Math.round(zoom * 100)}%</span>
                  </label>
                  <input
                    type="range"
                    min="100"
                    max="300"
                    step="5"
                    value={Math.round(zoom * 100)}
                    onChange={(e) => setZoom(Number(e.target.value) / 100)}
                  />
                </div>
              )}
              <div className="field">
                <label>Make values easier to read</label>
                <div className="chip-row">
                  <Toggle on={gray} onChange={setGray}>
                    Black &amp; white
                  </Toggle>
                </div>
              </div>
              <div className="field">
                <label>
                  Contrast <span className="value">{contrast}%</span>
                </label>
                <input
                  type="range"
                  min="50"
                  max="200"
                  step="5"
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label>
                  Brightness <span className="value">{brightness}%</span>
                </label>
                <input
                  type="range"
                  min="50"
                  max="150"
                  step="5"
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                />
              </div>
            </>
          )}

          {category === 'paper' && (
            <>
              <div className="field">
                <label>Paper size</label>
                <div className="layout-options">
                  {PAPER_PRESETS.map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className={'layout-opt' + (paperKey === p.key ? ' selected' : '')}
                      onClick={() => {
                        if (p.key === 'custom') setCustomMm({ w: paper.w, h: paper.h })
                        setPaperKey(p.key)
                      }}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              {paperKey !== 'custom' && (
                <div className="field">
                  <label>Orientation</label>
                  <Segmented
                    label="Orientation"
                    value={orientation}
                    onChange={setOrientation}
                    options={[
                      { key: 'portrait', label: 'Portrait' },
                      { key: 'landscape', label: 'Landscape' },
                    ]}
                  />
                </div>
              )}
              <div className="field">
                <label>Units</label>
                <Segmented
                  label="Units"
                  value={unit}
                  onChange={setUnit}
                  options={UNITS.map((u) => ({ key: u.key, label: u.label }))}
                />
              </div>
              {paperKey === 'custom' ? (
                <div className="field num-row">
                  <NumberField
                    label="Width"
                    suffix={unit}
                    min="1"
                    value={fmt(fromMm(customMm.w, unit))}
                    onChange={(v) => {
                      const mm = toMm(Number(v), unit)
                      if (mm > 0) setCustomMm((c) => ({ ...c, w: clamp(mm, 10, 5000) }))
                    }}
                  />
                  <NumberField
                    label="Height"
                    suffix={unit}
                    min="1"
                    value={fmt(fromMm(customMm.h, unit))}
                    onChange={(v) => {
                      const mm = toMm(Number(v), unit)
                      if (mm > 0) setCustomMm((c) => ({ ...c, h: clamp(mm, 10, 5000) }))
                    }}
                  />
                </div>
              ) : (
                <div className="field-note">
                  {fmt(fromMm(paper.w, unit))} × {fmt(fromMm(paper.h, unit))} {unit}
                </div>
              )}
            </>
          )}

          {category === 'grid' && (
            <>
              <div className="field">
                <label>Grid type</label>
                <Segmented
                  label="Grid type"
                  value={gridMode}
                  onChange={setGridMode}
                  options={[
                    { key: 'count', label: 'Number of squares' },
                    { key: 'size', label: 'Square size' },
                  ]}
                />
              </div>

              {gridMode === 'count' ? (
                <>
                  <div className="field">
                    <label>Quick pick</label>
                    <div className="layout-options">
                      {COUNT_PRESETS.map(([c, r]) => (
                        <button
                          key={`${c}x${r}`}
                          type="button"
                          className={'layout-opt' + (cols === c && rows === r && !square ? ' selected' : '')}
                          onClick={() => {
                            setCols(c)
                            setRows(r)
                            setSquare(false)
                          }}
                        >
                          {c} × {r}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="field num-row">
                    <NumberField
                      label="Columns"
                      min="1"
                      max="60"
                      step="1"
                      value={cols}
                      onChange={(v) => setCols(clamp(Math.round(Number(v)) || 1, 1, 60))}
                    />
                    {!square && (
                      <NumberField
                        label="Rows"
                        min="1"
                        max="60"
                        step="1"
                        value={rows}
                        onChange={(v) => setRows(clamp(Math.round(Number(v)) || 1, 1, 60))}
                      />
                    )}
                  </div>
                  <div className="field">
                    <div className="chip-row">
                      <Toggle on={square} onChange={setSquare}>
                        Keep squares square
                      </Toggle>
                    </div>
                    <div className="field-note">
                      {square
                        ? 'Rows follow the columns so every square is the same on both sides; the bottom row may be shorter.'
                        : 'Cells stretch to fill the paper, so they follow its shape.'}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="field">
                    <label>Quick pick</label>
                    <div className="layout-options">
                      {CELL_PRESETS_CM.map((cm) => (
                        <button
                          key={cm}
                          type="button"
                          className={'layout-opt' + (Math.abs(cellMm - cm * 10) < 0.01 ? ' selected' : '')}
                          onClick={() => setCellMm(cm * 10)}
                        >
                          {cm} cm
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="field">
                    <NumberField
                      label="Square size"
                      suffix={unit}
                      min="0.1"
                      value={fmt(fromMm(cellMm, unit))}
                      onChange={(v) => {
                        const mm = toMm(Number(v), unit)
                        if (mm > 0) setCellMm(clamp(mm, 2, 500))
                      }}
                    />
                    <div className="field-note">
                      Squares start at the top-left; the right and bottom edges may have partial squares.
                    </div>
                  </div>
                </>
              )}

              <div className="summary-card">
                <div className="summary-title">
                  {geometry.cols} × {geometry.rows} squares
                </div>
                <div className="summary-text">
                  Each square is {fmt(cellW)} × {fmt(cellH)} {unit} on {paperLabel}
                  {partial ? ' (edge squares may be smaller)' : ''}. Mark the same squares on your paper to match.
                </div>
              </div>

              <div className="field">
                <label>Extra guides</label>
                <div className="chip-row">
                  <Toggle on={subdivide} onChange={setSubdivide}>
                    Half squares
                  </Toggle>
                  <Toggle on={center} onChange={setCenter}>
                    Center lines
                  </Toggle>
                  <Toggle on={diagonals} onChange={setDiagonals}>
                    Diagonals
                  </Toggle>
                </div>
              </div>
            </>
          )}

          {category === 'style' && (
            <>
              <div className="field">
                <label>Line color</label>
                <div className="swatches">
                  {LINE_COLORS.map((c) => (
                    <button
                      key={c.hex}
                      type="button"
                      className={'swatch' + (!customSelected && lineColor === c.hex ? ' selected' : '')}
                      style={{ background: c.hex, boxShadow: c.hex === '#ffffff' ? 'inset 0 0 0 1px #cbd5e1' : undefined }}
                      title={c.label}
                      aria-label={c.label}
                      onClick={() => {
                        setLineColor(c.hex)
                        setCustomSelected(false)
                      }}
                    />
                  ))}
                  <ColorPicker
                    value={customColor}
                    selected={customSelected}
                    ariaLabel="Custom line color"
                    onChange={(hex) => {
                      setCustomColor(hex)
                      setLineColor(hex)
                      setCustomSelected(true)
                    }}
                  />
                </div>
              </div>
              <div className="field">
                <label>
                  Line opacity <span className="value">{opacity}%</span>
                </label>
                <input
                  type="range"
                  min="20"
                  max="100"
                  step="5"
                  value={opacity}
                  onChange={(e) => setOpacity(Number(e.target.value))}
                />
              </div>
              <div className="field">
                <label>Line thickness</label>
                <Segmented
                  label="Line thickness"
                  value={thickness}
                  onChange={setThickness}
                  options={[
                    { key: 'thin', label: 'Thin' },
                    { key: 'medium', label: 'Medium' },
                    { key: 'thick', label: 'Thick' },
                  ]}
                />
              </div>
              <div className="field">
                <label>Visibility</label>
                <div className="chip-row">
                  <Toggle on={halo} onChange={setHalo}>
                    Edge shadow
                  </Toggle>
                </div>
                <div className="field-note">
                  A soft outline in the opposite tone keeps the lines readable over light and dark areas.
                </div>
              </div>
              <div className="field">
                <label>Square labels</label>
                <Segmented
                  label="Square labels"
                  value={labels}
                  onChange={setLabels}
                  options={[
                    { key: 'off', label: 'Off' },
                    { key: 'edges', label: 'Edges' },
                    { key: 'cells', label: 'Every square' },
                  ]}
                />
                <div className="field-note">
                  {labels === 'edges'
                    ? 'Letters across the top, numbers down the side, so you can say "C4".'
                    : labels === 'cells'
                      ? 'Each square is named by its column and row, like A1.'
                      : 'No labels.'}
                </div>
              </div>
            </>
          )}

          {category === 'export' && (
            <>
              <div className="field">
                <label>Resolution</label>
                <Segmented
                  label="Resolution"
                  value={dpi}
                  onChange={setDpi}
                  options={[
                    { key: 150, label: '150 dpi' },
                    { key: 300, label: '300 dpi' },
                  ]}
                />
              </div>
              <div className="field">
                <button className="btn btn-primary btn-full" type="button" disabled={!image || !!busy} onClick={downloadPng}>
                  <i className="fa-solid fa-image" aria-hidden="true" /> {busy === 'png' ? 'Preparing…' : 'Download PNG'}
                </button>
              </div>
              <div className="field">
                <button className="btn btn-full" type="button" disabled={!image || !!busy} onClick={downloadPdf}>
                  <i className="fa-solid fa-file-pdf" aria-hidden="true" /> {busy === 'pdf' ? 'Preparing…' : 'Download PDF (actual size)'}
                </button>
                <div className="field-note">
                  The PDF is exactly {fmt(fromMm(paper.w, unit))} × {fmt(fromMm(paper.h, unit))} {unit}. Print at 100% (“actual
                  size”) to get a gridded copy at true scale.
                </div>
              </div>
              {notice && <div className="cap-notice">{notice}</div>}
            </>
          )}
        </div>
      </section>

      <main
        className="viewer"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          loadFile(e.dataTransfer.files?.[0])
        }}
      >
        <ZoomStage resetKey={`${paperKey}-${orientation}-${image?.url || 'none'}`} onPinchStart={endDrag}>
          {image ? (
            <canvas
              ref={canvasRef}
              className={'composite-canvas' + (fit === 'fill' ? ' draggable' : '')}
              width={canvasSize.w}
              height={canvasSize.h}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
            />
          ) : (
            <div className="grid-empty">
              <div className="grid-empty-icon">
                <i className="fa-solid fa-table-cells" aria-hidden="true" />
              </div>
              <h2 className="grid-empty-title">Add a reference image</h2>
              <p className="grid-empty-text">
                Lay a grid over it, then draw the same squares on your paper to keep your composition and proportions
                accurate.
              </p>
              <button className="btn btn-primary" type="button" onClick={() => fileInputRef.current?.click()}>
                <i className="fa-solid fa-arrow-up-from-bracket" aria-hidden="true" /> Upload image
              </button>
              {notice && <div className="cap-notice">{notice}</div>}
            </div>
          )}
        </ZoomStage>
      </main>
    </div>
  )
}
