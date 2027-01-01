import { useMemo, useRef, useState } from 'react';
import { compareKey, keyPrompt, parseKey, type Comparison } from '../keys.ts';
import { readPasted } from '../scan/key.ts';
import type { Module } from '../types.ts';
import { Close } from './icons.tsx';

const TEXT = /\.(txt|md|csv|tsv)$/i;

/** Brings in a second answer key and shows how it compares before anything is changed. */
export function KeyUpload({ modules, file: own, current, onApply, onClose }: {
  modules: Module[]; file: string; current: number; onApply: (c: Comparison) => void; onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [scanned, setScanned] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const total = modules.reduce((n, m) => n + m.questions.length, 0);

  const result = useMemo(() => {
    if (!text.trim()) return null;
    let groups = parseKey(text);
    // "a b c 12 d": bare answers in order, for the module on screen.
    if (!groups.length && /^[\sa-d\d.,;/-]+$/i.test(text))
      groups = [{ section: null, module: null, answers: new Map(readPasted(text).map((a, i) => [i + 1, a])) }];
    return compareKey(modules, groups, current, scanned);
  }, [text, modules, current, scanned]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(keyPrompt(modules));
      setCopied(true);
    } catch {
      setError('Copying is blocked in this browser. Open "See the prompt" below and copy it by hand.');
    }
  };
  const read = async (file: File) => {
    // The test's own key would always agree with itself and prove nothing.
    if (file.name === own) return setError('That is the test PDF itself, so its key would only agree with itself. Use a key from somewhere else.');
    setError('');
    setBusy(true);
    try {
      const got = TEXT.test(file.name) || file.type.startsWith('text/')
        ? { text: await file.text(), scanned: false }
        : await (await import('../scan/scan.ts')).readKeyPicture(file);
      setText(got.text);
      setScanned(got.scanned);
      if (!got.text.trim()) setError('No answers were found in that file. Try pasting them instead.');
    } catch (e) {
      console.error(e);
      setError('That file could not be read. Use a text file, PDF or picture, or paste the answers.');
    }
    setBusy(false);
  };

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="key-title" onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <div className="card key-upload" onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) read(e.dataTransfer.files[0]); }}>
        <div className="drop-head"><h2 id="key-title">Check the answers with a second key</h2>
          <button className="icon" aria-label="Close" onClick={onClose}><Close /></button></div>
        <p>Have an AI solve the test, then bring its answers here. Where both keys agree, the answer is confirmed. Where they differ, you decide.</p>
        <ol className="key-steps">
          <li><h3>Ask an AI to solve it</h3>
            <p>Copy this prompt, then paste it into <a href="https://gemini.google.com/app" target="_blank" rel="noreferrer">Gemini</a> or <a href="https://claude.ai/new" target="_blank" rel="noreferrer">Claude</a> with your test PDF attached.</p>
            <button className="primary" autoFocus onClick={copy}>{copied ? 'Prompt copied' : 'Copy the prompt'}</button>
            <details><summary>See the prompt</summary><pre>{keyPrompt(modules)}</pre></details></li>
          <li><h3>Bring back the answers</h3>
            <p>Paste the reply, or upload a text file, PDF or screenshot of a key.</p>
            <textarea rows={6} aria-label="Answers" placeholder={'Math Module 1\n1. B\n2. 23/30'} value={text} onChange={(e) => { setText(e.target.value); setError(''); if (!e.target.value) setScanned(false); }} />
            <button className="pill small" disabled={busy} onClick={() => picker.current?.click()}>{busy ? 'Reading the file' : 'Upload a key file'}</button>
            <input ref={picker} type="file" hidden accept=".txt,.md,.csv,.tsv,.pdf,image/*" onChange={(e) => { if (e.target.files?.[0]) read(e.target.files[0]); e.target.value = ''; }} /></li>
        </ol>
        {error && <p className="warn" role="alert">{error}</p>}
        {result && (
          <div className="key-result" role="status">
            {result.found === 0 ? <p>No answers that fit this test yet. Each line should look like "12. B".</p> : <>
              <p><b>{result.found}</b> of {total} questions have an answer in this key.</p>
              <ul>
                {result.agree > 0 && <li><b>{result.agree}</b> match the key you already have</li>}
                {result.filled > 0 && <li><b>{result.filled}</b> fill in a missing answer</li>}
                {result.replaced > 0 && <li><b>{result.replaced}</b> replace an answer that didn't fit its question</li>}
                {result.differ > 0 && <li><b>{result.differ}</b> disagree, so you'll be asked to choose</li>}
              </ul>
              {scanned && <p>This key was read from a picture, so compare it with the original. Answers already marked for a look stay marked.</p>}</>}
          </div>
        )}
        <div className="actions"><button className="primary" disabled={!result?.found} onClick={() => result && onApply(result)}>Use this key</button>
          <button className="pill" onClick={onClose}>Cancel</button></div>
      </div>
    </div>
  );
}
