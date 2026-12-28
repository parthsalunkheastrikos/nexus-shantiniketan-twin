import { create } from 'zustand'
/** Width taken by the right-hand panel, so that other controls stay clear of it. */
export const useLayout = create<{ right: number }>()(() => ({ right: 0 }))
