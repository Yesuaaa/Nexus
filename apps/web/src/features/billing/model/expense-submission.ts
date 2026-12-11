import { ApiError } from "../../auth/api/auth-api.ts"

export type ExpenseSubmission = {
  idempotencyKey: string
  description: string
  category: string
  amount: string
  expenseDate: string
  vendor: string
  reference: string
  note: string
  projectId: string | null
  receipt?: {
    uploadId: string
    name: string
    mimeType: string
    content: string
  } | null
}

const storeName = "pending"

// Conflicts that concern the record itself, never an earlier attempt with the
// same key: the API answers a key it has already used before checking these.
const refusalCodes = ["REQUEST_CLOSED", "REPLACEMENT_UNAVAILABLE"]

/**
 * Whether the server certainly created nothing for this submission, so the
 * saved copy can go and the form can reopen. Anything else (lost response,
 * timeout, key conflict, changed session) has to be retried with the same key.
 */
export function submissionRefused(reason: unknown, firstAttempt: boolean) {
  if (!(reason instanceof ApiError)) return false
  if (reason.code && refusalCodes.includes(reason.code)) return true
  if ([400, 413, 422].includes(reason.status)) return true
  // Can be answered before the key is looked up, so on a retry they prove nothing.
  return firstAttempt && [403, 404].includes(reason.status)
}

async function openSubmissions() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("nexus-expense-submissions", 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function submissionTransaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => () => T,
) {
  const db = await openSubmissions()
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode, {
        durability: "strict",
      })
      const result = action(transaction.objectStore(storeName))
      transaction.oncomplete = () => resolve(result())
      transaction.onabort = () => reject(transaction.error)
    })
  } finally {
    db.close()
  }
}

export function readBillingSubmission<T>(storageKey: string) {
  return submissionTransaction("readonly", (store) => {
    const request = store.get(storageKey)
    return () => request.result as T | undefined
  })
}

export function saveBillingSubmission(
  storageKey: string,
  submission: { idempotencyKey: string },
) {
  return submissionTransaction("readwrite", (store) => {
    const request = store.add(submission, storageKey)
    return () => request.result
  })
}

export function clearBillingSubmission(
  storageKey: string,
  idempotencyKey: string,
) {
  return submissionTransaction("readwrite", (store) => {
    const request = store.get(storageKey)
    request.onsuccess = () => {
      const current = request.result as { idempotencyKey: string } | undefined
      if (current?.idempotencyKey === idempotencyKey) store.delete(storageKey)
    }
    return () => undefined
  })
}

/**
 * Removes everything this account left waiting, receipts included, when the
 * person signs out. Signing out must still work if the browser blocks storage.
 */
export async function forgetAccountSubmissions(accountId: string) {
  const payments = `vendor-payment:${accountId}:`
  try {
    await submissionTransaction("readwrite", (store) => {
      store.delete(accountId)
      store.delete(`invoice:${accountId}`)
      store.delete(IDBKeyRange.bound(payments, payments + "￿"))
      return () => undefined
    })
  } catch {
    // Nothing was stored, or nothing more can be done here.
  }
}

export function readExpenseSubmission(accountId: string) {
  return readBillingSubmission<ExpenseSubmission>(accountId)
}

export const saveExpenseSubmission: (
  accountId: string,
  submission: ExpenseSubmission,
) => Promise<IDBValidKey> = saveBillingSubmission

export const clearExpenseSubmission = clearBillingSubmission
