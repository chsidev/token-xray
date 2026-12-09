import { View } from 'react-native'

import { useGoBack } from '@/features/shell/use-go-back'
import { Button } from '@/theme/components/Button'
import { Icon } from '@/theme/components/Icon'
import { Screen } from '@/theme/components/Screen'
import { Text } from '@/theme/components/Text'
import { TopBar } from '@/theme/components/TopBar'
import { cx } from '@/theme/cx'
import { colors } from '@/theme/tokens'

const corners = [
  'left-0 top-0 rounded-tl-2xl border-l-[3px] border-t-[3px]',
  'right-0 top-0 rounded-tr-2xl border-r-[3px] border-t-[3px]',
  'bottom-0 left-0 rounded-bl-2xl border-b-[3px] border-l-[3px]',
  'bottom-0 right-0 rounded-br-2xl border-b-[3px] border-r-[3px]',
]

/** Reads a token's QR code. This shell shows the frame and the way back to pasting. */
export function ScanScreen() {
  const goBack = useGoBack()

  return (
    <Screen
      contentClassName="items-center justify-center gap-8"
      edges={['top', 'bottom']}
      footer={
        <Button icon="paste" onPress={goBack} variant="secondary">
          Paste an address instead
        </Button>
      }
      header={<TopBar action="close" onAction={goBack} title="Scan a QR code" />}
      scroll={false}
    >
      <View accessibilityLabel="QR code frame" className="size-70 items-center justify-center rounded-2xl bg-surface">
        {corners.map((corner) => (
          <View className={cx('absolute size-12 border-accent', corner)} key={corner} />
        ))}
        <Icon color={colors.line3} name="scan" size={64} strokeWidth={1.5} />
      </View>
      <Text className="max-w-80 text-center" tone="ink-2">
        {"Point the camera at a token's QR code, on a poster, a website or another phone."}
      </Text>
    </Screen>
  )
}
