// Minimal single-page PDF holding one JPEG, sized exactly to the paper so it
// prints at true scale (print at 100% / "actual size").
const enc = new TextEncoder()

export async function buildPdf(canvas, paperWmm, paperHmm) {
  const jpeg = await new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), 'image/jpeg', 0.92),
  )
  const jpegBytes = new Uint8Array(await jpeg.arrayBuffer())

  const wPt = ((paperWmm / 25.4) * 72).toFixed(2)
  const hPt = ((paperHmm / 25.4) * 72).toFixed(2)
  const content = `q ${wPt} 0 0 ${hPt} 0 0 cm /Im0 Do Q`

  const parts = []
  const offsets = []
  let length = 0
  const push = (bytes) => {
    const b = typeof bytes === 'string' ? enc.encode(bytes) : bytes
    parts.push(b)
    length += b.length
  }
  const startObj = (n) => {
    offsets[n] = length
    push(`${n} 0 obj\n`)
  }

  push('%PDF-1.4\n')
  startObj(1)
  push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n')
  startObj(2)
  push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n')
  startObj(3)
  push(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${wPt} ${hPt}] ` +
      '/Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
  )
  startObj(4)
  push(
    `<< /Type /XObject /Subtype /Image /Width ${canvas.width} /Height ${canvas.height} ` +
      `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpegBytes.length} >>\nstream\n`,
  )
  push(jpegBytes)
  push('\nendstream\nendobj\n')
  startObj(5)
  push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream\nendobj\n`)

  const xrefAt = length
  push('xref\n0 6\n0000000000 65535 f \n')
  for (let n = 1; n <= 5; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`)
  push(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF\n`)

  return new Blob(parts, { type: 'application/pdf' })
}
