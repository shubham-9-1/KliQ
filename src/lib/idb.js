// Minimal IndexedDB key-value store for large learning data (document page
// text, generated lessons, chat history) that does not fit in localStorage.
const DB_NAME = 'kliq-learning-db'
const STORE = 'kv'
let dbPromise = null

function openDb() {
  if (!globalThis.indexedDB) return Promise.reject(new Error('This browser does not support IndexedDB, so documents cannot be saved.'))
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1)
      request.onupgradeneeded = () => request.result.createObjectStore(STORE)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
  return dbPromise
}

function run(mode, operation) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE, mode)
    const request = operation(transaction.objectStore(STORE))
    transaction.oncomplete = () => resolve(request?.result)
    transaction.onerror = () => reject(transaction.error || new Error('Browser storage failed. Free some space and try again.'))
    transaction.onabort = () => reject(transaction.error || new Error('Browser storage is full. Remove a document and try again.'))
  }))
}

export const idbGet = (key) => run('readonly', (store) => store.get(key))
export const idbSet = (key, value) => run('readwrite', (store) => store.put(value, key))
export const idbDelete = (key) => run('readwrite', (store) => store.delete(key))
export const idbDeletePrefix = (prefix) => run('readwrite', (store) => store.delete(IDBKeyRange.bound(prefix, `${prefix}\uffff`)))
