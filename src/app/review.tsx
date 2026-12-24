import { Donut } from '@/components/donut'
import { InsightCard } from '@/components/insight-card'
import { ProCard } from '@/components/pro-card'
import { NumberTicker } from '@/components/number'
import { SheetScreen, useSheetRoute } from '@/components/sheet-screen'
import { TextReveal, TextShimmer } from '@/components/text-animation'
import { useColors } from '@/hooks/use-colors'
import { useToday } from '@/hooks/use-today'
import { addDays, formatDay, formatRange, fromKey, startOfWeek, toKey, weekDays } from '@/lib/dates'
import { HabitIcon } from '@/components/habit-icon'
import { inProgress, shortStreak, streakInfo } from '@/lib/habits'
import { insights, summarizeWeek, type WeekSummary } from '@/lib/insights'
import { letterFor, weekFacts, writesOnDevice } from '@/lib/letter'
import type { DateKey, WeekStart } from '@/lib/dates'
import type { Habit } from '@/lib/habits'
import type { Letter } from '@/lib/store'
import { useEffect, useState } from 'react'
import Animated, { FadeIn } from 'react-native-reanimated'
import { FREE_LETTERS, usePro } from '@/lib/pro'
import { useHabits, useSettings } from '@/lib/store'
import { SymbolView } from 'expo-symbols'
import { Text, View } from 'react-native'

function verdict(percent: number) {
  if (percent >= 85) return 'A great week. Keep the rhythm going.'
  if (percent >= 60) return 'A solid week. Small wins add up.'
  if (percent > 0) return 'A new week is a clean slate. Pick one habit to focus on.'
  return 'Nothing logged last week. Start small: one habit, one day.'
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View className='flex-1 gap-0.5 rounded-2xl border border-border bg-surface px-4 py-3'>
      <NumberTicker value={value} className='text-2xl font-bold text-foreground' />
      <Text className='text-xs font-medium text-muted'>{label}</Text>
    </View>
  )
}

type LetterCardProps = { habits: Habit[]; days: DateKey[]; today: DateKey; weekStartsOn: WeekStart; summary: WeekSummary }

/**
 * A short, kind note about the week. On iPhones with Apple Intelligence it's
 * written on the device by Apple's model; elsewhere the app writes it from the
 * same facts. Either way nothing leaves the phone.
 */
function LetterCard({ habits, days, today, weekStartsOn, summary }: LetterCardProps) {
  const colors = useColors()
  const [letter, setLetter] = useState<Letter | null>(null)
  const signature = JSON.stringify([days[0], summary, habits.map((habit) => [habit.id, habit.log, habit.missReasons, habit.smallDone])])

  useEffect(() => {
    let cancelled = false
    weekFacts(habits, days, today, weekStartsOn, summary)
      .then((facts) => letterFor(days[0], facts))
      .then((result) => {
        if (!cancelled) setLetter(result)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // The signature stands in for the inputs, which are new arrays on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  return (
    <View className='gap-3 rounded-2xl border border-border bg-surface p-4'>
      <View className='flex-row items-center gap-2'>
        <SymbolView name={{ ios: 'envelope.open.fill', android: 'drafts' }} size={18} tintColor={colors.primary} />
        <Text className='flex-1 text-[15px] font-semibold text-foreground'>Your week, in a letter</Text>
      </View>
      {letter ? (
        <Animated.Text entering={FadeIn.duration(400)} className='text-[16px] leading-[24px] text-foreground'>
          {letter.text}
        </Animated.Text>
      ) : (
        <TextShimmer className='text-[16px]'>{writesOnDevice() ? 'Writing your letter on this iPhone…' : 'Writing your letter…'}</TextShimmer>
      )}
      <Text className='text-xs text-muted'>
        {letter?.onDevice ? 'Written on this iPhone by Apple Intelligence. Nothing left your phone.' : 'Written from your week, on this device.'}
      </Text>
    </View>
  )
}

/** Last week at a glance: how it went, what helped, and where each streak stands. */
export default function ReviewScreen() {
  const sheet = useSheetRoute()
  const colors = useColors()
  const habits = inProgress(useHabits())
  const { weekStartsOn, letters } = useSettings()
  const today = useToday()

  const start = addDays(startOfWeek(fromKey(today), weekStartsOn), -7)
  const days = weekDays(start).map(toKey)
  const summary = summarizeWeek(habits, days, today, weekStartsOn)
  const top = insights(habits, today, weekStartsOn)[0]
  // A letter already written stays readable, with or without Pro.
  const lettered = usePro().has('letters') || !!letters[toKey(start)] || Object.keys(letters).length < FREE_LETTERS
  const quitting = habits.some((habit) => habit.kind === 'quit')

  return (
    <SheetScreen title='Week in Review' sheet={sheet} contentClassName='gap-6 px-4 pt-4 pb-10'>
        <Text className='text-center font-semibold text-muted'>{formatRange(start, addDays(start, 6))}</Text>

        <View className='items-center gap-5'>
          <Donut segments={[{ value: summary.percent, color: colors.primary }]} total={100} size={200} thickness={16} gap={0}>
            <View className='items-center'>
              <NumberTicker value={summary.percent} suffix='%' className='text-5xl font-bold text-foreground' />
              <Text className='text-sm text-muted'>on track</Text>
            </View>
          </Donut>
          <TextReveal text={verdict(summary.percent)} className='text-center text-xl font-semibold text-foreground' delay={250} />
        </View>

        <View className='gap-3'>
          <View className='flex-row gap-3'>
            <Stat value={summary.perfectDays} label={summary.perfectDays === 1 ? 'Perfect day' : 'Perfect days'} />
            <Stat value={summary.comebacks} label={summary.comebacks === 1 ? 'Comeback' : 'Comebacks'} />
          </View>
          {quitting ? (
            <View className='flex-row gap-3'>
              <Stat value={summary.urges} label='Urges beaten' />
              <Stat value={summary.slips} label={summary.slips === 1 ? 'Slip' : 'Slips'} />
            </View>
          ) : null}
        </View>

        {summary.bestDay ? (
          <InsightCard
            headline={`Best day: ${formatDay(summary.bestDay, { weekday: 'long' })}`}
            detail='The day you kept the most habits on track.'
            icon={{ ios: 'star.circle.fill', android: 'stars' }}
          />
        ) : null}
        {habits.length === 0 ? null : lettered ? (
          <LetterCard habits={habits} days={days} today={today} weekStartsOn={weekStartsOn} summary={summary} />
        ) : (
          <ProCard feature='letters' headline='Your week, in a letter' detail={`You’ve read your ${FREE_LETTERS} free letters. Pro writes one every week.`} />
        )}

        {top ? <InsightCard {...top} /> : null}

        {habits.length > 0 ? (
          <View className='gap-2'>
            <Text className='ms-2 font-semibold text-muted'>Streaks</Text>
            <View className='rounded-2xl border border-border bg-surface px-4'>
              {habits.map((habit, index) => {
                const { current, state } = streakInfo(habit, today, weekStartsOn)
                return (
                  <View key={habit.id} className={`flex-row items-center gap-3 py-3 ${index > 0 ? 'border-t border-border' : ''}`}>
                    <HabitIcon icon={habit.icon} size={18} color={colors.muted} />
                    <Text className='flex-1 text-[15px] text-foreground' numberOfLines={1}>
                      {habit.name}
                    </Text>
                    {state === 'bent' ? <Text className='text-xs font-medium text-warning'>At risk</Text> : null}
                    <Text className='text-[15px] font-semibold text-foreground' style={{ fontVariant: ['tabular-nums'] }}>
                      {shortStreak(habit, current)}
                    </Text>
                  </View>
                )
              })}
            </View>
          </View>
        ) : null}
    </SheetScreen>
  )
}
