import { setAmount } from '@/lib/check-off'
import { todayKey } from '@/lib/dates'
import { countOn, isDaily } from '@/lib/habits'
import { getHabits } from '@/lib/store'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef } from 'react'
import { View } from 'react-native'

/**
 * bendwell://log/<id>, written to an NFC tag (or any link): logs one for today,
 * then shows the habit. A goal like 3 times a week marks the day instead, so
 * a second tap the same day changes nothing.
 */
export default function LogLink() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const done = useRef(false)

  useEffect(() => {
    if (done.current) return
    done.current = true
    const habit = getHabits().find((item) => item.id === id)
    if (!habit) {
      router.replace('/')
      return
    }
    const day = todayKey()
    const count = countOn(habit, day)
    if (habit.kind === 'build' && !isDaily(habit)) {
      if (count === 0) setAmount(habit, day, 1)
    } else {
      setAmount(habit, day, count + 1)
    }
    router.replace({ pathname: '/habit/[id]', params: { id: habit.id } })
  }, [id])

  return <View className='flex-1 bg-background' />
}
