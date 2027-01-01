import { useSyncExternalStore } from 'react';
import { addTest, listTests } from './db.ts';
import type { Progress } from './scan/scan.ts';

export interface Upload { id: string; file: string; status: 'waiting' | 'scanning' | 'done' | 'failed'; progress: Progress | null; testId?: string; error?: string }

// Kept outside React so a scan carries on while you look at other pages.
let uploads: Upload[] = [];
const listeners = new Set<() => void>();
const set = (next: Upload[]) => { uploads = next; listeners.forEach((l) => l()); };
const patch = (id: string, change: Partial<Upload>) => set(uploads.map((u) => (u.id === id ? { ...u, ...change } : u)));
export const useUploads = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => uploads);
export const dismiss = (id: string) => set(uploads.filter((u) => u.id !== id));

/** "ElitePracticeX10 @EliteXSAT (1).pdf" becomes "Elite Practice X10". */
export function niceName(file: string, taken: string[]): string {
  const base = file.replace(/\.pdf$/i, '').replace(/@\S+/g, ' ').replace(/\(\d+\)/g, ' ').replace(/[_\-–.]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/([A-Za-z]{2,})(\d)/g, '$1 $2').replace(/\s+/g, ' ').trim() || 'Practice Test';
  const name = base[0].toUpperCase() + base.slice(1);
  let out = name;
  for (let n = 2; taken.includes(out); n++) out = `${name} (${n})`;
  return out;
}

let chain: Promise<void> = Promise.resolve();
export function upload(files: Iterable<File>) {
  for (const file of files) {
    const id = crypto.randomUUID();
    const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    set([...uploads, { id, file: file.name, status: pdf ? 'waiting' : 'failed', progress: null, error: pdf ? undefined : 'This is not a PDF.' }]);
    if (pdf) chain = chain.then(() => one(id, file));
  }
}

async function one(id: string, file: File) {
  patch(id, { status: 'scanning' });
  try {
    const { scanPdf } = await import('./scan/scan.ts');
    const { test, pages } = await scanPdf(file, (progress) => patch(id, { progress }));
    test.name = niceName(file.name, (await listTests()).map((t) => t.name));
    await addTest(test, pages);
    // Asks the browser not to clear saved tests when disk space runs low.
    navigator.storage?.persist?.();
    patch(id, { status: 'done', testId: test.id });
  } catch (e) {
    console.error(e);
    const name = e instanceof Error ? e.name : '';
    patch(id, {
      status: 'failed',
      error: name === 'PasswordException' ? 'This PDF has a password. Remove it, then upload the PDF again.'
        : name === 'QuotaExceededError' ? 'There is not enough storage left in this browser. Delete an old test and try again.'
          : name === 'InvalidPDFException' ? 'This file is damaged or is not a real PDF.'
            : e instanceof Error && e.message.startsWith('No questions') ? e.message
              : 'The scan did not finish. Check your internet connection (the text reader downloads once) and try again.',
    });
  }
}
