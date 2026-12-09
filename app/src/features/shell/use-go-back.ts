import { useRouter } from 'expo-router'

/** Back if there is somewhere to go back to (a screen opened from a link may have no history), else home. */
export function useGoBack() {
  const router = useRouter()

  return () => {
    if (router.canGoBack()) {
      router.back()
    } else {
      router.replace('/')
    }
  }
}
