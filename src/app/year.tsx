import { Button } from '@/components/button'
import { Donut } from '@/components/donut'
import { NumberTicker } from '@/components/number'
import { useColors } from '@/hooks/use-colors'
import { useToday } from '@/hooks/use-today'
import { APP_NAME } from '@/lib/brand'
import { addDays, type DateKey, fromKey, startOfWeek, toKey, type WeekStart, weekDays } from '@/lib/dates'
import type { Habit } from '@/lib/habits'
import { summarizeWeek } from '@/lib/insights'
import { useHabits, useSettings } from '@/lib/store'
import * as Haptics from 'expo-haptics'
import { Stack } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { type ComponentRef, useMemo, useRef, useState } from 'react'
import { Alert, ScrollView, Text, useWindowDimensions, View } from 'react-native'
import { captureRef } from 'react-native-view-shot'

/** Four rows of thirteen: one row per quarter. */
const COLUMNS = 13

type WeekRing = { start: DateKey; percent: number; future: boolean; empty: boolean }

function yearWeeks(habits: Habit[], year: number, today: DateKey, weekStartsOn: WeekStart): WeekRing[] {
  const first = startOfWeek(new Date(year, 0, 1), weekStartsOn)
  const weeks: WeekRing[] = []
  for (let start = first; start.getFullYear() <= year && weeks.length < 53; start = addDays(start, 7)) {
    if (start.getFullYear() > year) break
    const days = weekDays(start).map(toKey)
    const future = days[0] > today
    const active = habits.some((habit) => habit.since <= days[6])
    const { percent } = future || !active ? { percent: 0 } : summarizeWeek(habits, days, today, weekStartsOn)
    weeks.push({ start: days[0], percent, future, empty: !active })
  }
  return weeks.slice(0, 52)
}

/**
 * The year as art: a ring per week, filled by how much of it was on track.
 * The poster is captured as an image to share.
 */
export default function YearScreen() {
  const colors = useColors()
  const habits = useHabits()
  const { weekStartsOn } = useSettings()
  const today = useToday()
  const year = fromKey(today).getFullYear()
  const { width } = useWindowDimensions()
  const poster = useRef<ComponentRef<typeof View>>(null)
  const [sharing, setSharing] = useState(false)

  const weeks = useMemo(() => yearWeeks(habits, year, today, weekStartsOn), [habits, year, today, weekStartsOn])
  const totals = useMemo(() => {
    const days: DateKey[] = []
    for (let day = new Date(year, 0, 1); day.getFullYear() === year && toKey(day) <= today; day = addDays(day, 1)) {
      days.push(toKey(day))
    }
    return summarizeWeek(habits, days, today, weekStartsOn)
  }, [habits, year, today, weekStartsOn])
  const bestWeek = weeks.reduce((best, week) => Math.max(best, week.percent), 0)

  // Poster padding 24 each side, page padding 16 each side, 4pt between rings.
  const posterWidth = Math.min(width - 32, 520)
  const ring = Math.floor((posterWidth - 48 - (COLUMNS - 1) * 4) / COLUMNS)

  const share = async () => {
    if (!poster.current) return
    setSharing(true)
    try {
      const uri = await captureRef(poster, { format: 'png', quality: 1, result: 'tmpfile' })
      if (!(await Sharing.isAvailableAsync())) {
        Alert.alert('Sharing isn’t available on this device')
        return
      }
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: `My ${year} in habits` })
    } catch {
      Alert.alert('Couldn’t make the image', 'Please try again.')
    } finally {
      setSharing(false)
    }
  }

  return (
    <>
      <Stack.Screen options={{ headerTitle: 'Your Year', headerTitleStyle: { color: colors.foreground } }} />
      <ScrollView className='bg-background' contentInsetAdjustmentBehavior='automatic' contentContainerClassName='items-center gap-6 px-4 pt-4 pb-10'>
        <View
          ref={poster}
          collapsable={false}
          className='gap-6 rounded-3xl border border-border bg-surface p-6'
          style={{ width: posterWidth }}
          accessible
          accessibilityLabel={`${year}: on track ${totals.percent} percent of the time, ${totals.perfectDays} perfect days.`}
        >
          <View className='flex-row items-end justify-between'>
            <Text className='text-5xl font-bold text-foreground' style={{ fontVariant: ['tabular-nums'] }}>
              {year}
            </Text>
            <Text className='pb-2 text-sm font-semibold text-muted'>{APP_NAME}</Text>
          </View>

          <View className='flex-row flex-wrap' style={{ gap: 4 }}>
            {weeks.map((week) =>
              week.future || week.empty ? (
                <View key={week.start} style={{ width: ring, height: ring }} className='items-center justify-center'>
                  <View className='size-1 rounded-full bg-border' />
                </View>
              ) : (
                <Donut
                  key={week.start}
                  segments={[{ value: Math.max(week.percent, 4), color: colors.primary }]}
                  total={100}
                  size={ring}
                  thickness={Math.max(3, Math.round(ring / 6))}
                  gap={0}
                  accessible={false}
                />
              ),
            )}
          </View>

          <View className='flex-row justify-between'>
            <View>
              <NumberTicker value={totals.percent} suffix='%' className='text-2xl font-bold text-foreground' />
              <Text className='text-xs text-muted'>on track</Text>
            </View>
            <View>
              <NumberTicker value={totals.perfectDays} className='text-2xl font-bold text-foreground' />
              <Text className='text-xs text-muted'>perfect days</Text>
            </View>
            <View>
              <NumberTicker value={totals.comebacks} className='text-2xl font-bold text-foreground' />
              <Text className='text-xs text-muted'>comebacks</Text>
            </View>
            <View>
              <NumberTicker value={bestWeek} suffix='%' className='text-2xl font-bold text-foreground' />
              <Text className='text-xs text-muted'>best week</Text>
            </View>
          </View>
        </View>

        <Text className='px-6 text-center text-sm text-muted'>
          Each ring is a week, filled by how much of it you kept on track. Missed weeks still count: they make the comebacks.
        </Text>

        <Button className='self-stretch' onPress={share} disabled={sharing}>
          {sharing ? 'Preparing…' : 'Share Image'}
        </Button>
      </ScrollView>
    </>
  )
}
