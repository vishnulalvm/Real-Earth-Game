/** Whether somebody is speaking into the microphone just now. Only the ring around its button needs to know. */
import { useSyncExternalStore } from 'react'

let now = false; const all = new Set<() => void>()
export const hearing = { set(on: boolean) { if (on === now) return; now = on; for (const f of all) f() } }
export const useHearing = (): boolean => useSyncExternalStore((f) => { all.add(f); return () => { all.delete(f) } }, () => now)
