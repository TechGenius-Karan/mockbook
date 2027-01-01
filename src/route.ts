import { useSyncExternalStore } from 'react';

// Hash routes work on any static host without server rewrites.
export const go = (path: string) => { location.hash = `#/${path}`; };
const subscribe = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export const useRoute = () => useSyncExternalStore(subscribe, () => location.hash).replace(/^#\/?/, '').split('/');
