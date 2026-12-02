"use client"
import { useEffect, useState } from "react"
import { apiStreamRequest } from "./auth-api"

export function useAuthenticatedPdfPreview(path: string, revision = "") {
  const [preview, setPreview] = useState({
    key: "",
    url: "",
    error: "",
  })
  const previewKey = path + ":" + revision
  const previewLoading = Boolean(path && preview.key !== previewKey)
  const previewUrl = preview.key === previewKey ? preview.url : ""
  const previewError = preview.key === previewKey ? preview.error : ""
  useEffect(() => {
    let active = true
    let url = ""
    if (!path) return
    const controller = new AbortController()
    void apiStreamRequest(path, { signal: controller.signal })
      .then((response) => {
        if (!response.headers.get("content-type")?.includes("application/pdf"))
          throw new Error("Invalid PDF document")
        return response.blob()
      })
      .then(async (blob) => {
        if ((await blob.slice(0, 5).text()) !== "%PDF-")
          throw new Error("Invalid PDF document")
        if (!active) return
        url = URL.createObjectURL(blob)
        setPreview({ key: previewKey, url, error: "" })
      })
      .catch(() => {
        if (active)
          setPreview({
            key: previewKey,
            url: "",
            error: "Couldn't load the PDF preview.",
          })
      })
    return () => {
      active = false
      controller.abort()
      if (url) URL.revokeObjectURL(url)
    }
  }, [path, previewKey])
  return { previewLoading, previewUrl, previewError }
}
