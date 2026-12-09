import { useRouter } from 'expo-router'

import { useGoBack } from '@/features/shell/use-go-back'
import { Button } from '@/theme/components/Button'
import { EmptyState } from '@/theme/components/EmptyState'
import { Screen } from '@/theme/components/Screen'
import { TopBar } from '@/theme/components/TopBar'

/** Where a link to a page the app doesn't have lands. */
export function NotFoundScreen() {
  const router = useRouter()
  const goBack = useGoBack()

  return (
    <Screen contentClassName="justify-center" edges={['top', 'bottom']} header={<TopBar onAction={goBack} />}>
      <EmptyState
        actions={
          <Button icon="search" onPress={() => router.replace('/')}>
            Check a token
          </Button>
        }
        body="The link you followed doesn't match anything in Token X-ray."
        icon="question"
        title="Nothing here"
      />
    </Screen>
  )
}
