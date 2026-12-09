import { FadeInDown } from 'react-native-reanimated'

import { LIST_ENTER_MS, listEnterDelay } from '@/theme/motion'

/** How far a row rises as it fades in, in px: a nudge, not a slide. */
const LIST_RISE = 8

/**
 * The entrance for row `index` of a list: a short fade and rise, staggered from the top, the whole list in place
 * within 300 ms. Pass it to an Animated.View's `entering`. Like every Reanimated animation here it follows the
 * system setting: with "remove animations" on, the row is simply there.
 */
export function listEntering(index: number) {
  return FadeInDown.duration(LIST_ENTER_MS)
    .delay(listEnterDelay(index))
    .withInitialValues({ opacity: 0, transform: [{ translateY: LIST_RISE }] })
}
