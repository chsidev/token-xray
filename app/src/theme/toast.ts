import { atom } from 'nanostores'

export type ToastMessage = { id: number; message: string }

/** The toast on screen, if any. One at a time: a new one replaces the old. */
export const $toast = atom<ToastMessage | null>(null)

let nextId = 1

/** Shows a short message near the bottom of the screen for a few seconds. */
export function showToast(message: string): void {
  $toast.set({ id: nextId++, message })
}

/** Takes the toast down, unless a newer one has replaced it already. */
export function dismissToast(id: number): void {
  if ($toast.get()?.id === id) {
    $toast.set(null)
  }
}
