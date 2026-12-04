import { createRequire } from "node:module"
import { Worker } from "node:worker_threads"
import { fail } from "../../shared/http-error.js"

const nonPdfWhitespace = /[^\t\n\f\r ]/

function classicXrefMatchesObjects(
  source: string,
  offset: number,
  footer: number,
) {
  const trailer = source.indexOf("trailer", offset + 4)
  if (
    trailer < 0 ||
    trailer >= footer ||
    !/^\s*<</.test(source.slice(trailer + 7, footer))
  )
    return false
  const lines = source.slice(offset + 4, trailer).split(/\r\n|\r|\n/)
  let objectNumber = 0
  let remaining = 0
  let hasEntries = false
  for (const raw of lines) {
    const line = raw.trim()
    if (!line) continue
    if (!remaining) {
      const subsection = /^(\d+)[\t ]+(\d+)$/.exec(line)
      if (!subsection) return false
      objectNumber = Number(subsection[1])
      remaining = Number(subsection[2])
      if (
        !Number.isSafeInteger(objectNumber) ||
        !Number.isSafeInteger(remaining) ||
        remaining > lines.length
      )
        return false
      continue
    }
    const entry = /^(\d{10})[\t ]+(\d{5})[\t ]+([nf])$/.exec(line)
    if (!entry) return false
    if (entry[3] === "n") {
      const position = Number(entry[1])
      const header = /^(\d+)\s+(\d+)\s+obj\b/.exec(
        source.slice(position, position + 80),
      )
      if (
        position >= offset ||
        !header ||
        Number(header[1]) !== objectNumber ||
        Number(header[2]) !== Number(entry[2])
      )
        return false
    }
    hasEntries = true
    objectNumber++
    remaining--
  }
  if (remaining !== 0) return false
  return { hasEntries, dictionary: source.slice(trailer + 7, footer) }
}

function xrefStreamDictionary(source: string, offset: number, footer: number) {
  const stream = source.indexOf("stream", offset)
  if (stream < 0 || stream >= footer) return false
  const dictionary = source.slice(offset, stream)
  const header = /^\d+\s+\d+\s+obj\s*/.exec(dictionary)
  return (
    header &&
    /\/Type\s*\/XRef\b/.test(dictionary) && {
      stream: offset + header[0].length,
    }
  )
}

function crossReferenceOffset(source: string) {
  const end = source.lastIndexOf("%%EOF")
  if (
    end < 0 ||
    nonPdfWhitespace.test(source.slice(end + 5).replaceAll("\0", ""))
  )
    return false
  const footer = source.lastIndexOf("startxref", end)
  if (footer < 0 || end - footer > 1024) return false
  const pointer = /^\s*(\d+)\s*$/.exec(source.slice(footer + 9, end))
  if (!pointer) return false
  const offset = Number(pointer[1])
  if (!Number.isSafeInteger(offset) || offset < 8 || offset >= footer)
    return false
  if (!/^xref\s/.test(source.slice(offset, offset + 6)))
    return xrefStreamDictionary(source, offset, footer)

  const table = classicXrefMatchesObjects(source, offset, footer)
  if (!table) return false
  // Some Office exports append an empty table that points at the earlier
  // table, with an optional supplemental cross-reference stream.
  if (!table.hasEntries) {
    const previous = Number(/\/Prev\s+(\d+)\b/.exec(table.dictionary)?.[1])
    if (!(previous >= 8 && previous < offset)) return false
    const earlier = /^xref\s/.test(source.slice(previous, previous + 6))
      ? classicXrefMatchesObjects(source, previous, offset)
      : false
    if (!earlier || !earlier.hasEntries) return false
  }
  const supplemental = /\/XRefStm\s+(\d+)\b/.exec(table.dictionary)
  if (!supplemental) return { stream: null }
  const streamOffset = Number(supplemental[1])
  return (
    streamOffset >= 8 &&
    streamOffset < offset &&
    xrefStreamDictionary(source, streamOffset, offset)
  )
}

const pdfLibrary = createRequire(import.meta.url).resolve("pdf-lib")
// Keep parser exceptions and work on compressed PDF objects off the API
// event loop. Only the bytes and fixed parser configuration enter the worker.
const parsePdf = String.raw`
  const { parentPort, workerData } = require("node:worker_threads")
  const { PDFDocument, PDFObjectParser, PDFRawStream, PDFName, PDFNumber, PDFArray, decodePDFRawStream } =
    require(workerData.library)

  function validStream(document, offset) {
    const object = PDFObjectParser.forBytes(workerData.bytes.subarray(offset), document.context).parseObject()
    if (!(object instanceof PDFRawStream)) return false
    const numbers = array => array.asArray().map(value => value.asNumber())
    const size = object.dict.lookup(PDFName.of("Size"), PDFNumber).asNumber()
    const widths = numbers(object.dict.lookup(PDFName.of("W"), PDFArray))
    const index = object.dict.lookupMaybe(PDFName.of("Index"), PDFArray)
    const sections = index ? numbers(index) : [0, size]
    if (widths.length !== 3 || widths.some(n => !Number.isInteger(n) || n < 0 || n > 6) || sections.length % 2)
      return false
    const width = widths.reduce((total, n) => total + n, 0)
    let count = 0
    for (let i = 0; i < sections.length; i += 2) {
      const [first, length] = sections.slice(i, i + 2)
      if (!Number.isSafeInteger(first) || !Number.isSafeInteger(length) || first < 0 || length < 0 || first + length > size)
        return false
      count += length
    }
    if (!width || !count || count * width > workerData.bytes.length * 16) return false
    const decoded = decodePDFRawStream(object).decode()
    if (decoded.length !== width * count) return false
    const data = Buffer.from(workerData.bytes)
    let cursor = 0
    const read = length => {
      let value = 0
      while (length-- > 0) value = value * 256 + decoded[cursor++]
      return value
    }
    for (let i = 0; i < sections.length; i += 2) {
      const [first, length] = sections.slice(i, i + 2)
      for (let j = 0; j < length; j++) {
        const type = widths[0] ? read(widths[0]) : 1
        const location = read(widths[1])
        const generation = read(widths[2])
        if (type === 1) {
          const header = /^(\d+)\s+(\d+)\s+obj\b/.exec(data.toString("latin1", location, location + 80))
          if (!header || Number(header[1]) !== first + j || Number(header[2]) !== generation) return false
        }
      }
    }
    return true
  }

  PDFDocument.load(workerData.bytes, { throwOnInvalidObject: true, updateMetadata: false })
    .then(document => document.getPageCount() > 0 &&
      (workerData.stream === null || validStream(document, workerData.stream)))
    .then(valid => parentPort.postMessage(valid), () => parentPort.postMessage(false))
`

function parseWithinBudget(data: Buffer, stream: number | null) {
  return new Promise<boolean>((resolve) => {
    const worker = new Worker(parsePdf, {
      eval: true,
      workerData: { bytes: Uint8Array.from(data), stream, library: pdfLibrary },
      resourceLimits: { maxOldGenerationSizeMb: 96 },
    })
    let settled = false
    const finish = (valid: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(deadline)
      resolve(valid)
      void worker.terminate().catch(() => undefined)
    }
    const deadline = setTimeout(() => finish(false), 5000)
    worker.once("message", (valid: unknown) => finish(valid === true))
    worker.once("error", () => finish(false))
    worker.once("exit", () => finish(false))
  })
}

export async function validateReceiptPdf(data: Buffer) {
  const xref = crossReferenceOffset(data.toString("latin1"))
  if (!xref) fail(400, "Invalid PDF structure")
  let valid = false
  try {
    valid = await parseWithinBudget(data, xref.stream)
  } catch {
    fail(400, "Invalid PDF structure")
  }
  if (!valid) fail(400, "Invalid PDF structure")
}
