import type { ReactNode } from 'react'
import { KeyboardAvoidingView } from 'react-native'

/**
 * Wrap a screen that has a text field in this. Edge to edge, Android no longer resizes the window for the keyboard
 * (`adjustResize` is ignored), so the keyboard would cover the field and the button under it. This shrinks the
 * screen above the keyboard instead, and the screen's scroll view brings the focused field into view.
 */
export function KeyboardRoom({ children }: { children: ReactNode }) {
  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1 bg-ground">
      {children}
    </KeyboardAvoidingView>
  )
}
