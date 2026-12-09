import { useEffect, useState } from 'react'
import { useReducedMotion } from 'react-native-reanimated'

import { countUpAt } from '@/theme/motion'
import { motion } from '@/theme/tokens'

type Clock = { now: number; start: number }

/**
 * Counts up to `target` once, when the component first appears, over at most motion.slow. The clock starts on the
 * first frame after the number is on screen, so a slow mount can't use up the count before anyone sees it. With
 * the system's "remove animations" on it shows the number straight away. A later change of `target` shows the new
 * number as it is.
 */
export function useCountUp(target: number, durationMs: number = motion.slow): number {
  const reduceMotion = useReducedMotion()
  const [clock, setClock] = useState<Clock | null>(null)
  const elapsed = clock ? clock.now - clock.start : 0
  const done = reduceMotion || elapsed >= durationMs

  useEffect(() => {
    if (done) {
      return
    }
    const frame = requestAnimationFrame(() => {
      const now = Date.now()
      setClock((last) => ({ now, start: last?.start ?? now }))
    })
    return () => cancelAnimationFrame(frame)
  }, [clock, done])

  return done ? target : countUpAt(elapsed, target, durationMs)
}
