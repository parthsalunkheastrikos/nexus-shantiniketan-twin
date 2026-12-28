import type { ReactNode } from 'react'
/** A small line set drawn for this app. 20 px grid, 1.6 px stroke. */
const I = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 20 20" width="1.2em" height="1.2em" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
)
export const SearchIcon = () => <I><circle cx="9" cy="9" r="5.2" /><path d="m13 13 4 4" /></I>
export const CloseIcon = () => <I><path d="m5 5 10 10M15 5 5 15" /></I>
export const MallIcon = () => <I><path d="M3 16h14M4 16V8l6-3 6 3v8M8 16v-4h4v4" /></I>
export const ExplodeIcon = () => <I><path d="M4 5h12M4 10h12M4 15h12" /></I>
export const WalkIcon = () => <I><circle cx="10.5" cy="3.8" r="1.6" /><path d="M10 7v5l-3 5M10 12l3.5 4.5M6.5 10 10 7.5l4 2.5" /></I>
export const PlayIcon = () => <I><path d="M6 4.5v11l9-5.5z" /></I>
export const PauseIcon = () => <I><path d="M7 5v10M13 5v10" /></I>
export const RouteIcon = () => <I><circle cx="5" cy="15" r="1.8" /><circle cx="15" cy="5" r="1.8" /><path d="M7 15h5a3 3 0 0 0 0-6H8a2.5 2.5 0 0 1 0-4h5" /></I>
export const ChevronIcon = () => <I><path d="m8 5 5 5-5 5" /></I>
