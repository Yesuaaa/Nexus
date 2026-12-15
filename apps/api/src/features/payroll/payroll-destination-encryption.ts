import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

const algorithm = "aes-256-gcm"

function encryptionKey(): Buffer {
  const encoded = process.env.PAYROLL_DESTINATION_ENCRYPTION_KEY
  if (!encoded || !/^[0-9a-fA-F]{64}$/.test(encoded)) {
    throw new Error("Payroll destination encryption is not configured")
  }
  return Buffer.from(encoded, "hex")
}

export function requirePayrollDestinationEncryption(): void {
  encryptionKey()
}

function associatedData(employeeId: string, destinationId: string): Buffer {
  return Buffer.from(JSON.stringify([employeeId, destinationId]), "utf8")
}

export function encryptPayrollDestination(
  identifier: string,
  employeeId: string,
  destinationId: string,
) {
  const nonce = randomBytes(12)
  const cipher = createCipheriv(algorithm, encryptionKey(), nonce)
  cipher.setAAD(associatedData(employeeId, destinationId))
  const ciphertext = Buffer.concat([
    cipher.update(identifier, "utf8"),
    cipher.final(),
  ])
  return {
    version: 1,
    nonce: nonce.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
  }
}

export function decryptPayrollDestination(
  value: { version: number; nonce: string; ciphertext: string; tag: string },
  employeeId: string,
  destinationId: string,
) {
  if (value.version !== 1) throw new Error("Unsupported encryption version")
  const nonce = Buffer.from(value.nonce, "base64")
  const tag = Buffer.from(value.tag, "base64")
  if (nonce.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted payroll destination")
  }
  const decipher = createDecipheriv(algorithm, encryptionKey(), nonce)
  decipher.setAAD(associatedData(employeeId, destinationId))
  decipher.setAuthTag(tag)
  return Buffer.concat([
    decipher.update(Buffer.from(value.ciphertext, "base64")),
    decipher.final(),
  ]).toString("utf8")
}
