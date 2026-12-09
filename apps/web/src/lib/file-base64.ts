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
