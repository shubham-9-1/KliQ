import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist'
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
export { attachTopicText, pageTopics } from './pdfTopics.js'

GlobalWorkerOptions.workerSrc = pdfWorkerUrl

export const MAX_PDF_SIZE_BYTES = 20 * 1024 * 1024
export const MAX_PDF_PAGES = 300
export const MAX_EXTRACTED_CHARACTERS = 60000

export async function extractPdf(file) {
  if (!file || (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf')) {
    throw new Error('Please choose a PDF file.')
  }
  if (file.size > MAX_PDF_SIZE_BYTES) {
    throw new Error('PDF is larger than 20 MB. Choose a smaller file.')
  }

  let loadingTask
  try {
    loadingTask = getDocument({ data: new Uint8Array(await file.arrayBuffer()) })
    const document = await loadingTask.promise
    if (document.numPages > MAX_PDF_PAGES) {
      throw new Error(`This PDF has ${document.numPages} pages. The limit is ${MAX_PDF_PAGES} pages.`)
    }

    let remainingCharacters = MAX_EXTRACTED_CHARACTERS
    const pages = []
    for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber += 1) {
      const page = await document.getPage(pageNumber)
      const content = await page.getTextContent()
      const text = content.items.map((item) => `${item.str || ''}${item.hasEOL ? '\n' : ' '}`).join('').trim()
      const excerpt = text.slice(0, remainingCharacters)
      remainingCharacters -= excerpt.length
      pages.push({ pageNumber, text: excerpt })
    }
    if (!pages.some(({ text }) => text.trim())) {
      throw new Error('No selectable text was found. Scanned/image-only PDFs are not supported yet.')
    }
    return { filename: file.name, pages, truncated: remainingCharacters === 0 }
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith('This PDF') || error.message.startsWith('No selectable'))) throw error
    throw new Error('Could not read this PDF. It may be damaged, encrypted, or password protected.')
  } finally {
    await loadingTask?.destroy()
  }
}
