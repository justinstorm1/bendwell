import type { LiveActivityFactory } from 'expo-widgets'
import type { TodayActivityProps, UrgeActivityProps } from './types'

// Live Activities are iOS only. Elsewhere there are none to start.
export const TodayActivity: LiveActivityFactory<TodayActivityProps> | null = null
export const UrgeActivity: LiveActivityFactory<UrgeActivityProps> | null = null
