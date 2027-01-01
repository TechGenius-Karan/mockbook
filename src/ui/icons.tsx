import type { ReactNode } from 'react';

const Svg = ({ children, size = 20, fill = 'none' }: { children: ReactNode; size?: number; fill?: string }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export const Bookmark = ({ on, size = 18 }: { on?: boolean; size?: number }) => (
  <Svg size={size} fill={on ? 'currentColor' : 'none'}><path d="M6 3h12v18l-6-5-6 5z" /></Svg>
);
export const Calc = () => <Svg><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01" /></Svg>;
export const Formula = () => <Svg><path d="M4 20 12 4l8 16zM9 20v-3h3" /></Svg>;
export const Pen = () => <Svg><path d="m4 20 1-5L16 4l4 4L9 19zM14 6l4 4" /></Svg>;
export const Dots = () => <Svg fill="currentColor"><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></Svg>;
export const Close = () => <Svg size={18}><path d="M5 5l14 14M19 5 5 19" /></Svg>;
export const Chevron = ({ up }: { up?: boolean }) => <Svg size={16}><path d={up ? 'm5 15 7-7 7 7' : 'm5 9 7 7 7-7'} /></Svg>;
export const Note = () => <Svg size={16}><path d="M5 4h14v11l-5 5H5zM14 20v-5h5" /></Svg>;
export const Trash = () => <Svg size={16}><path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13" /></Svg>;
export const Pin = () => <Svg size={14} fill="currentColor"><path d="M12 21s-6-6-6-11a6 6 0 0 1 12 0c0 5-6 11-6 11z" /></Svg>;
export const Download = () => <Svg size={18}><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" /></Svg>;
export const Flag = () => <Svg size={16}><path d="M12 4 2.5 20h19zM12 10v4M12 17h.01" /></Svg>;
export const Expand = () => <Svg size={16}><path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" /></Svg>;
