// Keeps each finished recording in the browser (IndexedDB) until the server
// confirms it is saved. If the connection drops or the page is closed, the
// recording survives and is uploaded when the learner resumes (plan.md §5.8).

export type PendingAnswer = {
  clientId: string
  sessionId: number
  index: number
  isFollowUp: boolean
  blob: Blob | null
  mimeType: string
  durationMs: number
  createdAt: number
}

const DB_NAME = 'edu-oral-assessment'
const STORE = 'pendingAnswers'

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'clientId' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } finally {
    db.close()
  }
}

/** Never let storage problems (private browsing, quota) block the assessment. */
async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn()
  } catch {
    return fallback
  }
}

export const pendingStore = {
  save: (p: PendingAnswer) => safe(() => run('readwrite', (s) => s.put(p)).then(() => undefined), undefined),
  remove: (clientId: string) => safe(() => run('readwrite', (s) => s.delete(clientId)).then(() => undefined), undefined),
  all: () => safe(() => run<PendingAnswer[]>('readonly', (s) => s.getAll()), [] as PendingAnswer[]),
}

export function newClientId(): string {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`
}
