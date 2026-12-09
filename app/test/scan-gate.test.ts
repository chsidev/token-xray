import { describe, expect, it } from 'vitest'

import { cameraAccess } from '@/features/input/camera-access'
import { createScanGate, SCAN_QUIET_MS } from '@/features/input/scan-gate'

describe('createScanGate', () => {
  it('lets a code through once while it stays in view (the camera reports it every frame)', () => {
    const gate = createScanGate()
    const frames = Array.from({ length: 60 }, (_, i) => gate.accept('code-a', 1000 + i * 33))
    expect(frames.filter(Boolean)).toHaveLength(1)
    expect(frames[0]).toBe(true)
  })

  it('counts the same code again once it has been out of view for the quiet period', () => {
    const gate = createScanGate()
    expect(gate.accept('code-a', 0)).toBe(true)
    expect(gate.accept('code-a', SCAN_QUIET_MS - 1)).toBe(false)
    // Still in view: each sighting pushes the quiet period on.
    expect(gate.accept('code-a', SCAN_QUIET_MS * 2 - 2)).toBe(false)
    expect(gate.accept('code-a', SCAN_QUIET_MS * 4)).toBe(true)
  })

  it('lets a different code through straight away', () => {
    const gate = createScanGate()
    expect(gate.accept('code-a', 0)).toBe(true)
    expect(gate.accept('code-b', 10)).toBe(true)
    expect(gate.accept('code-a', 20)).toBe(true)
  })

  it('hold() keeps a code that opened a sheet from reopening it the moment the sheet closes', () => {
    const gate = createScanGate()
    expect(gate.accept('code-a', 0)).toBe(true)
    // The sheet was open for 10 s with scanning paused; the code is still in view when it closes.
    gate.hold(10_000)
    expect(gate.accept('code-a', 10_050)).toBe(false)
  })

  it('hold() before any code is harmless', () => {
    const gate = createScanGate()
    gate.hold(0)
    expect(gate.accept('code-a', 1)).toBe(true)
  })
})

describe('cameraAccess', () => {
  it('waits for the answer, then shows the camera once allowed', () => {
    expect(cameraAccess(null)).toBe('checking')
    expect(cameraAccess({ canAskAgain: true, granted: true, status: 'granted' })).toBe('granted')
  })

  it('asks (with "Allow camera") while Android will still show its prompt', () => {
    expect(cameraAccess({ canAskAgain: true, granted: false, status: 'undetermined' })).toBe('ask')
    expect(cameraAccess({ canAskAgain: true, granted: false, status: 'denied' })).toBe('ask')
  })

  it('points to Settings once Android will not ask again', () => {
    expect(cameraAccess({ canAskAgain: false, granted: false, status: 'denied' })).toBe('denied')
  })
})
