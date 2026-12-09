import { useLocalSearchParams } from 'expo-router'

import { ResultScreen } from '@/features/xray/ResultScreen'

export default function ResultRoute() {
  const { address } = useLocalSearchParams<{ address: string }>()

  return <ResultScreen address={typeof address === 'string' ? address : ''} />
}
