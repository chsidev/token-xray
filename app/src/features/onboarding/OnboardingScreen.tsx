import { useFocusEffect, useRouter } from 'expo-router'
import { useCallback, useState } from 'react'
import { BackHandler, View } from 'react-native'
import Animated, { FadeInLeft, FadeInRight } from 'react-native-reanimated'

import { onboarding } from '@/features/onboarding/onboarding'
import { ConnectStep, WhatItDoesStep } from '@/features/onboarding/OnboardingSteps'
import { useAuth } from '@/features/wallet/use-auth'
import { Button } from '@/theme/components/Button'
import { IconButton } from '@/theme/components/IconButton'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'
import { cx } from '@/theme/cx'
import { motion, TOP_BAR_HEIGHT } from '@/theme/tokens'

type Step = 1 | 2
const STEPS = 2
/** How far a step slides as it fades in, in px. */
const STEP_SHIFT = 16

/**
 * First-run introduction, shown once (R84): what the app does, then an optional wallet sign-in. Skip, Not now and
 * finishing all mark it done and open the Check tab; a share or alert that starts the app never lands here.
 */
export function OnboardingScreen() {
  const router = useRouter()
  const auth = useAuth()
  const [step, setStep] = useState<Step>(1)
  // Which way the last move went, so the new step comes in from that side.
  const [forward, setForward] = useState(true)

  function go(next: Step) {
    setForward(next > step)
    setStep(next)
  }

  function finish() {
    onboarding.complete()
    router.replace('/')
  }

  // Android Back on step 2 returns to step 1; on step 1 it leaves the app as usual.
  useFocusEffect(
    useCallback(() => {
      if (step === 1) {
        return
      }
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        setForward(false)
        setStep(1)
        return true
      })
      return () => subscription.remove()
    }, [step]),
  )

  const signedIn = auth.account !== null
  const footer =
    step === 1 ? (
      <Button onPress={() => go(2)}>Next</Button>
    ) : signedIn ? (
      <Button icon="xray" onPress={finish}>
        Start checking
      </Button>
    ) : (
      <>
        <Button
          accessibilityHint="Opens your wallet app to approve the sign-in."
          icon="wallet"
          loading={auth.isSigningIn}
          onPress={() => void auth.signIn()}
        >
          {auth.isSigningIn ? 'Waiting for your wallet app' : 'Connect wallet'}
        </Button>
        <Button accessibilityHint="You can connect later from My wallet." onPress={finish} variant="ghost">
          Not now
        </Button>
      </>
    )

  return (
    <Screen
      contentClassName="gap-6"
      contentKey={step}
      edges={['top', 'bottom']}
      footer={footer}
      header={<Header onBack={() => go(1)} onSkip={finish} step={step} />}
    >
      <Animated.View
        entering={(forward ? FadeInRight : FadeInLeft)
          .duration(motion.base)
          .withInitialValues({ opacity: 0, transform: [{ translateX: forward ? STEP_SHIFT : -STEP_SHIFT }] })}
        key={step}
      >
        {step === 1 ? <WhatItDoesStep /> : <ConnectStep account={auth.account} error={auth.error} />}
      </Animated.View>
    </Screen>
  )
}

function Header({ onBack, onSkip, step }: { onBack: () => void; onSkip: () => void; step: Step }) {
  return (
    <View className="flex-row items-center justify-between px-2" style={{ height: TOP_BAR_HEIGHT }}>
      <View className="flex-1 items-start">
        {step > 1 ? <IconButton icon="back" label="Back" onPress={onBack} /> : null}
      </View>
      <View className="flex-row items-center gap-3">
        <View accessibilityElementsHidden className="flex-row gap-1.5" importantForAccessibility="no-hide-descendants">
          {Array.from({ length: STEPS }, (_, i) => (
            <View className={cx('h-1 w-6 rounded-full', i < step ? 'bg-accent' : 'bg-line-field')} key={i} />
          ))}
        </View>
        {/* Read out when the step changes, since the button that moved on stays where it was. */}
        <Text accessibilityLiveRegion="polite" variant="overline">{`Step ${step} of ${STEPS}`}</Text>
      </View>
      <View className="flex-1 items-end">
        {step === 1 ? (
          <Button
            accessibilityHint="Skips the introduction and opens the app."
            onPress={onSkip}
            size="md"
            variant="ghost"
          >
            Skip
          </Button>
        ) : null}
      </View>
    </View>
  )
}
