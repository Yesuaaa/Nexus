const pdfInteger = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 })

export function formatPdfAmount(value: string) {
  const [whole, fraction = "00"] = value.replace(/^-/, "").split(".")
  return `${value.startsWith("-") ? "-" : ""}${pdfInteger.format(BigInt(whole))}.${fraction.padEnd(2, "0")}`
}

/** Swaps common typed characters for ones the built-in fonts have. */
export function printableText(value: string) {
  return (
    value
      // Accented letters typed as two characters become the single one.
      .normalize("NFC")
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—−]/g, "-")
      .replace(/…/g, "...")
      .replace(/•/g, "-")
      .replace(/₱\s*/g, "PHP ")
  )
}

// Standard PDF text streams use WinAnsi for the built-in fonts.
export function pdfText(value: string) {
  return [...printableText(value)]
    .map((character) => {
      const code = character.codePointAt(0)!
      if (code > 255) return "?"
      if (code < 32 || code > 126 || "()".includes(character) || code === 92)
        return "\\" + code.toString(8).padStart(3, "0")
      return character
    })
    .join("")
}

export function wrapPdfText(value: string, limit: number) {
  const lines: string[] = []
  let rest = printableText(value).replace(/\s+/g, " ").trim()
  while (rest.length > limit) {
    const space = rest.lastIndexOf(" ", limit)
    const end = space > 0 ? space : limit
    lines.push(rest.slice(0, end))
    rest = rest.slice(end).trimStart()
  }
  return [...lines, rest]
}

export function serializePdf(
  pages: string[],
  logo?: { jpeg: string; width: number; height: number },
  typography: "courier" | "mixed" = "courier",
): Uint8Array<ArrayBuffer> {
  const mixed = typography === "mixed"
  const firstPageObject = (logo ? 6 : 5) + (mixed ? 2 : 0)
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count " +
      pages.length +
      " /Kids [" +
      pages.map((_, i) => firstPageObject + i * 2 + " 0 R").join(" ") +
      "] >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>",
  ]
  if (logo) {
    const stream = Buffer.from(logo.jpeg, "base64").toString("hex") + ">"
    objects.push(
      `<< /Type /XObject /Subtype /Image /Width ${logo.width} /Height ${logo.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter [/ASCIIHexDecode /DCTDecode] /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    )
  }
  if (mixed)
    for (const font of ["Helvetica", "Helvetica-Bold"])
      objects.push(
        `<< /Type /Font /Subtype /Type1 /BaseFont /${font} /Encoding /WinAnsiEncoding >>`,
      )
  for (const [index, stream] of pages.entries()) {
    objects.push(
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /Font << /F1 3 0 R /F2 4 0 R" +
        (mixed
          ? ` /F3 ${firstPageObject - 2} 0 R /F4 ${firstPageObject - 1} 0 R`
          : "") +
        " >>" +
        (logo ? " /XObject << /Logo 5 0 R >>" : "") +
        " >> /Contents " +
        (firstPageObject + 1 + index * 2) +
        " 0 R >>",
    )
    objects.push(
      "<< /Length " +
        Buffer.byteLength(stream) +
        " >>\nstream\n" +
        stream +
        "endstream",
    )
  }
  let pdf = "%PDF-1.4\n"
  const offsets = objects.map((body, index) => {
    const offset = Buffer.byteLength(pdf)
    pdf += index + 1 + " 0 obj\n" + body + "\nendobj\n"
    return offset
  })
  const xref = Buffer.byteLength(pdf)
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n"
  for (const offset of offsets)
    pdf += String(offset).padStart(10, "0") + " 00000 n \n"
  pdf +=
    "trailer\n<< /Size " +
    (objects.length + 1) +
    " /Root 1 0 R >>\nstartxref\n" +
    xref +
    "\n%%EOF\n"
  return Uint8Array.from(Buffer.from(pdf))
}
