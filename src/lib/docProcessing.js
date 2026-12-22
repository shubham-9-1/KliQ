// In-browser PDF processing: text extraction, structure detection (PDF
// bookmarks, then font-size headings, then page groups), and page rendering
// for OCR of scanned pages. The PDF file itself never leaves the browser.
import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { buildOutlineFromHeadings, pageGroupOutline, finalizeOutline } from './outline.js'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export const MAX_STUDIO_PDF_BYTES = 60 * 1024 * 1024
export const MAX_STUDIO_PAGES = 600
export const SCANNED_PAGE_CHARS = 25

export async function openPdf(file) {
  if (!file || (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf')) throw new Error('Please choose a PDF file.')
  if (file.size > MAX_STUDIO_PDF_BYTES) throw new Error('This PDF is larger than 60 MB. Split it into smaller parts and upload them separately.')
  const task = getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
  try {
    const pdf = await task.promise
    if (pdf.numPages > MAX_STUDIO_PAGES) throw new Error(`This PDF has ${pdf.numPages} pages. The limit is ${MAX_STUDIO_PAGES} pages per upload.`)
    return { pdf, task }
  } catch (error) {
    await task.destroy()
    if (error?.name === 'PasswordException') throw new Error('This PDF is password protected. Remove the password and upload it again.')
    if (error instanceof Error && error.message.startsWith('This PDF')) throw error
    throw new Error('Could not read this PDF. It may be damaged or not a real PDF file.')
  }
}

function lineItems(content) {
  // Group text items into lines and keep the largest font size on each line.
  const lines = []
  let current = { text: '', size: 0 }
  for (const item of content.items) {
    const size = Math.abs(item.transform?.[3] || item.height || 0)
    current.text += item.str || ''
    current.size = Math.max(current.size, item.str?.trim() ? size : 0)
    if (item.hasEOL) {
      lines.push(current)
      current = { text: '', size: 0 }
    } else if (item.str) current.text += ' '
  }
  if (current.text.trim()) lines.push(current)
  return lines.map(({ text, size }) => ({ text: text.replace(/\s+/g, ' ').trim(), size: Math.round(size * 10) / 10 })).filter(({ text }) => text)
}

export async function extractPages(pdf, onProgress) {
  const pages = []
  const lines = []
  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber)
    const content = await page.getTextContent()
    const pageLines = lineItems(content)
    pages.push({ pageNumber, text: pageLines.map(({ text }) => text).join('\n'), ocr: false })
    for (const line of pageLines.slice(0, 80)) lines.push({ ...line, page: pageNumber })
    page.cleanup()
    onProgress?.(pageNumber, pdf.numPages)
  }
  return { pages, lines }
}

async function resolvePage(pdf, dest) {
  try {
    const explicit = typeof dest === 'string' ? await pdf.getDestination(dest) : dest
    if (!Array.isArray(explicit) || !explicit[0]) return null
    return (await pdf.getPageIndex(explicit[0])) + 1
  } catch { return null }
}

export async function bookmarkHeadings(pdf) {
  let outline
  try { outline = await pdf.getOutline() } catch { return [] }
  if (!Array.isArray(outline) || !outline.length) return []
  const headings = []
  async function walk(items, level) {
    for (const item of items) {
      if (level > 2 || headings.length > 400) return
      const page = await resolvePage(pdf, item.dest)
      if (page && item.title?.trim()) headings.push({ text: item.title.trim(), page, level })
      if (item.items?.length) await walk(item.items, level + 1)
    }
  }
  await walk(outline, 1)
  return headings
}

export function detectFontHeadings(lines) {
  if (!lines.length) return []
  const sizeCounts = new Map()
  for (const { size, text } of lines) if (size) sizeCounts.set(size, (sizeCounts.get(size) || 0) + text.length)
  const bodySize = [...sizeCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || 0
  if (!bodySize) return []
  const isHeadingText = (text) => text.length >= 3 && text.length <= 90 && /[A-Za-z]/.test(text) && !/[.,;:]$/.test(text) && !/^\d+$/.test(text) && !/^(page|figure|fig\.|table)\s*\d+/i.test(text)
  const candidates = lines.filter(({ size, text }) => size >= bodySize * 1.18 && isHeadingText(text))
  const numbered = lines.filter(({ size, text }) => size >= bodySize && /^(chapter|unit|module|part)\s+[\divxlc]+\b|^\d{1,2}(\.\d{1,2})?\s+[A-Z]/i.test(text) && isHeadingText(text))
  const merged = [...candidates, ...numbered.filter((line) => !candidates.includes(line))].sort((a, b) => a.page - b.page)
  const sizes = [...new Set(merged.map(({ size }) => size))].sort((a, b) => b - a)
  const top = sizes[0]
  return merged.map(({ text, page, size }) => {
    const chapterLike = /^(chapter|unit|module|part)\s+[\divxlc]+\b/i.test(text) || /^\d{1,2}\s+[A-Z]/.test(text)
    const subLike = /^\d{1,2}\.\d{1,2}\s/.test(text)
    return { text, page, level: subLike ? 2 : chapterLike || size === top ? 1 : 2 }
  }).filter((heading, index, list) => list.findIndex(({ text, page }) => text === heading.text && page === heading.page) === index)
}

export function detectStructure({ pages, lines, bookmarks }) {
  const pageCount = pages.length
  if (bookmarks.length >= 2) {
    const outline = buildOutlineFromHeadings(bookmarks, pageCount)
    if (outline.length) return { chapters: finalizeOutline(outline), source: 'pdf-bookmarks', headings: bookmarks }
  }
  const headings = detectFontHeadings(lines)
  if (headings.length >= 3 && headings.length <= pageCount * 6) {
    const outline = buildOutlineFromHeadings(headings, pageCount)
    if (outline.length) return { chapters: finalizeOutline(outline), source: 'headings', headings }
  }
  return { chapters: finalizeOutline(pageGroupOutline(pages)), source: 'pages', headings }
}

export async function renderPageJpeg(pdf, pageNumber, maxWidth = 1400) {
  const page = await pdf.getPage(pageNumber)
  const base = page.getViewport({ scale: 1 })
  const scale = Math.min(2, maxWidth / base.width)
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  const context = canvas.getContext('2d')
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  await page.render({ canvasContext: context, viewport, canvas }).promise
  page.cleanup()
  let quality = 0.82
  let data = canvas.toDataURL('image/jpeg', quality)
  while (data.length > 2_600_000 && quality > 0.4) {
    quality -= 0.15
    data = canvas.toDataURL('image/jpeg', quality)
  }
  return data.split(',')[1]
}
