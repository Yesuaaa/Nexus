export function readFileBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error("Couldn't read this file."))
    reader.onload = () => {
      const value = reader.result
      if (typeof value !== "string")
        return reject(new Error("Couldn't read this file."))
      resolve(value.slice(value.indexOf(",") + 1))
    }
    reader.readAsDataURL(file)
  })
}

export async function prepareDocumentUpload(file: File) {
  if (!file.size || file.size > 5 * 1024 * 1024)
    throw new Error("Choose a nonempty file up to 5 MB.")
  const types: Record<string, string> = {
    pdf: "application/pdf",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    txt: "text/plain",
    doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  }
  const mimeType =
    file.type || types[file.name.split(".").at(-1)?.toLowerCase() || ""]
  if (!mimeType || !Object.values(types).includes(mimeType))
    throw new Error(
      "Choose a PDF, Word document, PNG, JPEG, or plain text file.",
    )
  return { name: file.name, mimeType, content: await readFileBase64(file) }
}
