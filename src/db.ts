import type { Attempt, Test } from './types.ts';

// Everything lives in this browser's IndexedDB. Nothing is uploaded anywhere.
let opening: Promise<IDBDatabase> | null = null;
function open() {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open('mockbook', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('tests', { keyPath: 'id' });
      r.result.createObjectStore('attempts', { keyPath: 'id' });
      r.result.createObjectStore('pages');
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => { opening = null; reject(r.error); };
  });
  return opening;
}

type Store = 'tests' | 'attempts' | 'pages';
async function run<T>(stores: Store[], mode: IDBTransactionMode, fn: (tx: IDBTransaction) => IDBRequest<T> | void) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const req = fn(tx);
    tx.oncomplete = () => resolve(req ? req.result : (undefined as T));
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

const pageRange = (testId: string) => IDBKeyRange.bound([testId, 0], [testId, Infinity]);

export const listTests = () => run<Test[]>(['tests'], 'readonly', (t) => t.objectStore('tests').getAll());
export const getTest = (id: string) => run<Test | undefined>(['tests'], 'readonly', (t) => t.objectStore('tests').get(id));
export const putTest = (test: Test) => run(['tests'], 'readwrite', (t) => { t.objectStore('tests').put(test); });
export const addTest = (test: Test, pages: Blob[]) =>
  run(['tests', 'pages'], 'readwrite', (t) => {
    t.objectStore('tests').put(test);
    pages.forEach((p, i) => t.objectStore('pages').put(p, [test.id, i]));
  });
export const deleteTest = (id: string) =>
  run(['tests', 'pages', 'attempts'], 'readwrite', (t) => {
    t.objectStore('tests').delete(id);
    t.objectStore('pages').delete(pageRange(id));
    const attempts = t.objectStore('attempts');
    attempts.openCursor().onsuccess = (e) => {
      const c = (e.target as IDBRequest<IDBCursorWithValue | null>).result;
      if (!c) return;
      if ((c.value as Attempt).testId === id) c.delete();
      c.continue();
    };
  });
export const getPage = (testId: string, i: number) =>
  run<Blob | undefined>(['pages'], 'readonly', (t) => t.objectStore('pages').get([testId, i]));

export const listAttempts = () => run<Attempt[]>(['attempts'], 'readonly', (t) => t.objectStore('attempts').getAll());
export const getAttempt = (id: string) => run<Attempt | undefined>(['attempts'], 'readonly', (t) => t.objectStore('attempts').get(id));
export const putAttempt = (a: Attempt) => run(['attempts'], 'readwrite', (t) => { t.objectStore('attempts').put(a); });
export const deleteAttempt = (id: string) => run(['attempts'], 'readwrite', (t) => { t.objectStore('attempts').delete(id); });
