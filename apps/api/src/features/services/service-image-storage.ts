import { randomUUID } from "node:crypto"
import { mkdir, unlink, writeFile } from "node:fs/promises"
import path from "node:path"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import { safeHttpsUrl } from "../../shared/validation.js"
import { safeLog } from "../../shared/safe-logger.js"

const defaultBucket = "service-images"
const maxImageBytes = 2 * 1024 * 1024
const allowedMimeTypes = ["image/jpeg", "image/png", "image/webp"]
const imagePattern =
  /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/
const extensions = { jpeg: "jpg", png: "png", webp: "webp" } as const
export const localServiceImageDirectory = path.resolve(
  process.cwd(),
  "uploads/service-images",
)
const localPrefix = "local-services/"
const localName = /^local-services\/[a-f0-9-]{36}\.(jpg|png|webp)$/

export async function uploadLocalServiceImage(
  dataUrl: string,
): Promise<string> {
  const match = dataUrl.match(imagePattern)
  if (!match)
    throw new ServiceImageStorageError("Service image data is invalid")
  const bytes = Buffer.from(match[2]!, "base64")
  if (!bytes.length || bytes.length > maxImageBytes)
    throw new ServiceImageStorageError("Service image exceeds the size limit")
  const name = `${randomUUID()}.${extensions[match[1] as keyof typeof extensions]}`
  await mkdir(localServiceImageDirectory, { recursive: true })
  await writeFile(path.join(localServiceImageDirectory, name), bytes, {
    flag: "wx",
  })
  return localPrefix + name
}

export async function removeLocalServiceImage(
  imagePath: string,
): Promise<void> {
  if (!localName.test(imagePath))
    throw new ServiceImageStorageError("Invalid local image path")
  await unlink(
    path.join(localServiceImageDirectory, imagePath.slice(localPrefix.length)),
  ).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error
  })
}

export type ServiceImageStorage = {
  upload(dataUrl: string, directory?: string): Promise<string>
  uploadWebp(data: Buffer, directory?: string): Promise<string>
  remove(path: string): Promise<void>
  publicUrl(path: string): string
}

export class ServiceImageStorageError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "ServiceImageStorageError"
  }
}

let storageOverride: ServiceImageStorage | undefined
let cachedStorage:
  { signature: string; storage: ServiceImageStorage } | undefined

export function setServiceImageStorageForTests(
  storage: ServiceImageStorage | undefined,
) {
  storageOverride = storage
}

function storageConfiguration() {
  const url = process.env.SUPABASE_URL?.trim()
  const secretKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const bucket =
    process.env.SUPABASE_SERVICE_IMAGES_BUCKET?.trim() || defaultBucket
  if (!url || !secretKey) {
    throw new ServiceImageStorageError(
      "Service image storage is not configured. Set SUPABASE_URL and SUPABASE_SECRET_KEY.",
    )
  }
  if (!/^[a-z0-9][a-z0-9._-]{1,62}$/.test(bucket)) {
    throw new ServiceImageStorageError("Service image bucket name is invalid")
  }
  return { url, secretKey, bucket }
}

function supabaseStorage({
  url,
  secretKey,
  bucket,
}: ReturnType<typeof storageConfiguration>): ServiceImageStorage {
  const client: SupabaseClient = createClient(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false,
    },
  })
  let bucketReady: Promise<void> | undefined

  function imagePath(directory: string, extension: string) {
    if (
      !/^[A-Za-z0-9_/-]{1,180}$/.test(directory) ||
      directory.includes("..")
    ) {
      throw new ServiceImageStorageError("Invalid image directory")
    }
    return `${directory}/${randomUUID()}.${extension}`
  }

  async function ensureBucket() {
    if (bucketReady) return bucketReady
    bucketReady = (async () => {
      const options = {
        public: true,
        allowedMimeTypes,
        fileSizeLimit: maxImageBytes,
      }
      const { data, error } = await client.storage.getBucket(bucket)
      const result =
        !error && data
          ? await client.storage.updateBucket(bucket, options)
          : await client.storage.createBucket(bucket, options)
      if (result.error) {
        safeLog(
          "error",
          "storage.service_image_bucket_setup_failed",
          { bucket },
          result.error,
        )
        throw new ServiceImageStorageError(
          "Service image storage could not be prepared. Check the Supabase Storage configuration.",
        )
      }
    })()
    try {
      await bucketReady
    } catch (error) {
      bucketReady = undefined
      throw error
    }
  }

  return {
    async upload(dataUrl, directory = "services") {
      const match = dataUrl.match(imagePattern)
      if (!match) {
        throw new ServiceImageStorageError("Service image data is invalid")
      }
      const subtype = match[1] as keyof typeof extensions
      const path = imagePath(directory, extensions[subtype])
      await ensureBucket()
      const { error } = await client.storage
        .from(bucket)
        .upload(path, Buffer.from(match[2]!, "base64"), {
          cacheControl: "31536000",
          contentType: `image/${subtype}`,
          upsert: false,
        })
      if (error) {
        safeLog(
          "error",
          "storage.service_image_upload_failed",
          { bucket, mimeType: `image/${subtype}` },
          error,
        )
        throw new ServiceImageStorageError(
          "The service image could not be uploaded. Please try again.",
        )
      }
      return path
    },

    async uploadWebp(data, directory = "services") {
      if (
        !data.length ||
        data.length > maxImageBytes ||
        data.subarray(0, 4).toString() !== "RIFF" ||
        data.subarray(8, 12).toString() !== "WEBP"
      ) {
        throw new ServiceImageStorageError("Service image data is invalid")
      }
      const path = imagePath(directory, "webp")
      await ensureBucket()
      const { error } = await client.storage.from(bucket).upload(path, data, {
        cacheControl: "31536000",
        contentType: "image/webp",
        upsert: false,
      })
      if (error) {
        console.error("Supabase service image upload failed", error)
        throw new ServiceImageStorageError(
          "The service image could not be uploaded. Please try again.",
        )
      }
      return path
    },

    async remove(path) {
      const { error } = await client.storage.from(bucket).remove([path])
      if (error) {
        safeLog(
          "error",
          "storage.service_image_removal_failed",
          { bucket },
          error,
        )
        throw new ServiceImageStorageError(
          "The previous service image could not be removed",
        )
      }
    },

    publicUrl(path) {
      return client.storage.from(bucket).getPublicUrl(path).data.publicUrl
    },
  }
}

export function getServiceImageStorage() {
  if (storageOverride) return storageOverride
  const configuration = storageConfiguration()
  const signature = `${configuration.url}\0${configuration.secretKey}\0${configuration.bucket}`
  if (cachedStorage?.signature === signature) return cachedStorage.storage
  const storage = supabaseStorage(configuration)
  cachedStorage = { signature, storage }
  return storage
}

export function serviceImagePublicUrl(path: string | null) {
  if (!path) return null
  if (localName.test(path))
    return `/api/service-images/${path.slice(localPrefix.length)}`
  try {
    return getServiceImageStorage().publicUrl(path)
  } catch (error) {
    if (error instanceof ServiceImageStorageError) return null
    throw error
  }
}

/** Uploaded image URL, else the fallback, limited to safe HTTPS URLs. */
export function profileImagePublicUrl(
  path: string | null,
  fallback?: string | null,
) {
  return safeHttpsUrl(serviceImagePublicUrl(path) || fallback)
}

/** A user's avatar: their upload, else their employee record's image. */
export function userImageUrl(user: {
  profileImagePath: string | null
  employee?: { profileImageUrl: string | null } | null
}) {
  return profileImagePublicUrl(
    user.profileImagePath,
    user.employee?.profileImageUrl,
  )
}
