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

export function readExpenseSubmission(accountId: string) {
  return readBillingSubmission<ExpenseSubmission>(accountId)
}

export const saveExpenseSubmission: (
  accountId: string,
  submission: ExpenseSubmission,
) => Promise<IDBValidKey> = saveBillingSubmission

export const clearExpenseSubmission = clearBillingSubmission
