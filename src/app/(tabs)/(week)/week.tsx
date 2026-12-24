import { Button } from '@/components/button'
import { InsightCard } from '@/components/insight-card'
import { ProCard } from '@/components/pro-card'
import { NumberTicker } from '@/components/number'
import { useColors } from '@/hooks/use-colors'
import { useToday } from '@/hooks/use-today'
import { clearDay, logHabit, toggleSkip } from '@/lib/check-off'
import { addDays, type DateKey, formatRange, fromKey, startOfWeek, toKey, type WeekStart, weekDays } from '@/lib/dates'
import { HabitIcon } from '@/components/habit-icon'
import {
  activeOn,
  countOn,
  describeGoal,
  describeStreak,
  type Habit,
  inProgress,
  isDaily,
  onlySmallOn,
  isDoneOn,
  isSkipped,
  shortStreak,
  streakInfo,
} from '@/lib/habits'
import { insights, summarizeWeek } from '@/lib/insights'
import { usePro } from '@/lib/pro'
import { useHabits, useSettings } from '@/lib/store'
import { toolbarIcons } from '@/lib/toolbar-icons'
import { router, Stack } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { useCSSVariable } from 'uniwind'

function weekTitle(offset: number, start: Date, end: Date) {
  if (offset === 0) return 'This Week'
  if (offset === -1) return 'Last Week'
  return formatRange(start, end)
}

/** A stat whose number rolls to each new value, with any unit after it held still. */
function Stat({ value, suffix, label }: { value: number; suffix?: string; label: string }) {
  return (
    <View className='flex-1 gap-0.5 rounded-2xl border border-border bg-surface px-4 py-3'>
      <NumberTicker value={value} suffix={suffix} className='text-2xl font-bold text-foreground' />
      <Text className='text-xs font-medium text-muted'>{label}</Text>
    </View>
  )
}

/** Long press on a day: take it off, or clear what was logged. */
function dayOptions(habit: Habit, day: DateKey, skipped: boolean, logged: boolean) {
  const date = fromKey(day).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
  Alert.alert(`${habit.name}, ${date}`, skipped ? 'This day is skipped. It doesn’t count for or against your streak.' : undefined, [
    { text: skipped ? 'Unskip Day' : 'Skip Day', onPress: () => toggleSkip(habit, day) },
    ...(logged ? [{ text: 'Clear Day', style: 'destructive' as const, onPress: () => clearDay(habit, day) }] : []),
    { text: 'Cancel', style: 'cancel' },
  ])
}

/** A count short enough for a day's circle: 6548 is "6.5k". Rounds down, so it never claims more than was logged. */
function shortCount(count: number) {
  const [scale, unit] = count >= 1_000_000 ? [1_000_000, 'm'] : count >= 1000 ? [1000, 'k'] : [1, '']
  const value = count / scale
  // Room for one decimal only below 10, and not beside a wide "m". The nudge keeps 0.1 + 0.7 from becoming 0.7.
  const step = value < 10 && unit !== 'm' ? 10 : 1
  return `${(Math.floor(value * step + 1e-6) / step).toLocaleString(undefined, { maximumFractionDigits: 1 })}${unit}`
}

/** A count inside a day's circle, smaller the longer it is. The circle can't grow with the system's text size. */
function CellCount({ count, className }: { count: number; className: string }) {
  const text = shortCount(count)
  return (
    <Text allowFontScaling={false} numberOfLines={1} className={`font-bold ${className}`} style={{ fontSize: text.length > 3 ? 10 : text.length > 2 ? 11 : 12 }}>
      {text}
    </Text>
  )
}

type CellProps = { habit: Habit; day: DateKey; today: DateKey; weekStartsOn: WeekStart }

/**
 * One day of one habit.
 * Build: filled when done, a ring with the count when partly done, tinted when
 * the period's goal was already met. Quit: a soft check when clean, the slip
 * count in red when over the limit, in amber while still within it.
 */
function WeekCell({ habit, day, today, weekStartsOn }: CellProps) {
  const success = useCSSVariable('--color-success') as string
  const future = day > today
  const inactive = !activeOn(habit, day) && countOn(habit, day) === 0
  const count = countOn(habit, day)
  const done = isDoneOn(habit, day, weekStartsOn)
  const skipped = isSkipped(habit, day)
  const muted = useCSSVariable('--color-muted') as string
  const primary = useCSSVariable('--color-primary') as string

  let shape = 'border-2 border-border-strong'
  let content = null
  let state = 'Not done'

  if (future || inactive) {
    shape = 'bg-background'
    state = future ? 'Upcoming' : 'Before this habit started'
  } else if (skipped) {
    shape = 'border-2 border-dashed border-border-strong'
    content = <SymbolView name={{ ios: 'forward.end.fill', android: 'skip_next' }} tintColor={muted} size={10} />
    state = 'Skipped'
  } else if (habit.kind === 'quit') {
    if (count === 0) {
      shape = 'bg-success/15'
      content = <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor={success} size={12} weight='bold' />
      state = 'Clean'
    } else {
      shape = done ? 'bg-warning' : 'bg-destructive'
      content = <CellCount count={count} className='text-white' />
      state = `${count} logged${done ? ', within the limit' : ', over the limit'}`
    }
  } else if (done && isDaily(habit) && onlySmallOn(habit, day)) {
    // A low-energy day: the small version counted in full.
    shape = 'bg-primary'
    content = <SymbolView name={{ ios: 'leaf.fill', android: 'eco' }} tintColor='#ffffff' size={12} />
    state = 'Small version, on a low-energy day'
  } else if ((count > 0 && (!isDaily(habit) || count >= habit.target)) || (done && isDaily(habit))) {
    shape = 'bg-primary'
    content = <SymbolView name={{ ios: 'checkmark', android: 'check' }} tintColor='#ffffff' size={14} weight='bold' />
    state = 'Done'
  } else if (onlySmallOn(habit, day)) {
    shape = 'border-2 border-primary'
    content = <SymbolView name={{ ios: 'leaf.fill', android: 'eco' }} tintColor={primary} size={11} />
    state = 'Small version: streak bent, not broken'
  } else if (count > 0) {
    shape = 'border-2 border-primary'
    content = <CellCount count={count} className='text-primary' />
    state = `${count} of ${habit.target}`
  } else if (done) {
    shape = 'bg-primary/15'
    state = 'Goal already met this period'
  }

  return (
    <Pressable
      disabled={future}
      onPress={() => logHabit(habit, day)}
      onLongPress={() => dayOptions(habit, day, skipped, count > 0)}
      accessibilityRole='button'
      accessibilityState={{ disabled: future }}
      accessibilityLabel={`${habit.name}, ${fromKey(day).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}, ${state}`}
      accessibilityHint={habit.kind === 'quit' ? 'Logs a slip. Long press to skip or clear the day.' : 'Logs it. Long press to skip or clear the day.'}
      hitSlop={4}
      className='w-9 items-center active:opacity-60'
    >
      <View className={`size-7 items-center justify-center rounded-full ${shape} ${future ? 'opacity-40' : ''}`}>
        {content}
      </View>
    </Pressable>
  )
}

type GridProps = { title: string; habits: Habit[]; days: DateKey[]; today: DateKey; weekStartsOn: WeekStart }

function HabitGrid({ title, habits, days, today, weekStartsOn }: GridProps) {
  const colors = useColors()
  if (habits.length === 0) return null

  return (
    <View className='gap-2'>
      <Text className='font-semibold ms-2 text-muted'>{title}</Text>
      <View className='rounded-2xl border border-border bg-surface px-4'>
        <View className='flex-row items-center py-3'>
          <View className='flex-1' />
          {days.map((day) => (
            <View key={day} className='w-9 items-center'>
              <Text className={`text-xs ${day === today ? 'font-bold text-primary' : 'font-medium text-muted'}`}>
                {fromKey(day).toLocaleDateString(undefined, { weekday: 'narrow' })}
              </Text>
              <Text className={`text-xs ${day === today ? 'font-bold text-primary' : 'text-muted'}`}>
                {fromKey(day).getDate()}
              </Text>
            </View>
          ))}
        </View>
        {habits.map((habit) => (
          <View key={habit.id} className='flex-row items-center border-t border-border py-3'>
            <Pressable
              onPress={() => router.push({ pathname: '/habit/[id]', params: { id: habit.id } })}
              accessibilityRole='button'
              accessibilityHint='Opens the habit'
              className='flex-1 flex-row items-center gap-2 pe-2 active:opacity-60'
            >
              <HabitIcon icon={habit.icon} color={colors.muted} size={16} />
              <View className='flex-1'>
                <Text className='text-[15px] font-medium text-foreground' numberOfLines={1}>{habit.name}</Text>
                <Text className='text-xs text-muted' numberOfLines={1}>{describeGoal(habit)}</Text>
              </View>
            </Pressable>
            {days.map((day) => (
              <WeekCell key={day} habit={habit} day={day} today={today} weekStartsOn={weekStartsOn} />
            ))}
          </View>
        ))}
      </View>
    </View>
  )
}

function LinkCard({
  icon,
  title,
  caption,
  onPress,
}: {
  icon: { ios: 'calendar.badge.checkmark' | 'circle.hexagongrid.fill'; android: 'event_available' | 'grid_view' }
  title: string
  caption: string
  onPress: () => void
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole='button'
      accessibilityLabel={`${title}. ${caption}`}
      className='flex-1 gap-2 rounded-2xl border border-border bg-surface p-4 active:opacity-70'
    >
      <SymbolView name={icon} size={24} tintColor={colors.primary} />
      <View>
        <Text className='text-[15px] font-semibold text-foreground'>{title}</Text>
        <Text className='text-xs text-muted'>{caption}</Text>
      </View>
    </Pressable>
  )
}

export default function WeekScreen() {
  const colors = useColors()
  // Graduated habits are on the Mastered shelf.
  const habits = inProgress(useHabits())
  const { weekStartsOn } = useSettings()
  const today = useToday()
  // 0 is this week, -1 last week, and so on.
  const [offset, setOffset] = useState(0)

  const start = addDays(startOfWeek(fromKey(today), weekStartsOn), offset * 7)
  const days = weekDays(start).map(toKey)
  // Only days that have happened, and only habits that existed on them, count.
  const { percent, perfectDays } = summarizeWeek(habits, days, today, weekStartsOn)
  const found = insights(habits, today, weekStartsOn).slice(0, 3)
  // Everyone sees the strongest pattern; Pro shows the rest.
  const patterns = usePro().has('insights') ? found : found.slice(0, 1)
  const hidden = found.length - patterns.length

  const streaks = habits.map((habit) => ({ habit, ...streakInfo(habit, today, weekStartsOn) }))
  const top = streaks.reduce<(typeof streaks)[number] | null>(
    (leader, entry) => (entry.current > (leader?.current ?? 0) ? entry : leader),
    null,
  )
  const longest = streaks.reduce<(typeof streaks)[number] | null>(
    (leader, entry) => (entry.best > (leader?.best ?? 0) ? entry : leader),
    null,
  )

  const building = habits.filter((habit) => habit.kind === 'build')
  const quitting = habits.filter((habit) => habit.kind === 'quit')

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: weekTitle(offset, start, addDays(start, 6)),
          headerLargeTitleEnabled: true,
          headerTitleStyle: { color: colors.foreground },
        }}
      />
      <Stack.Toolbar placement='right'>
        <Stack.Toolbar.Button
          icon={toolbarIcons.previous}
          accessibilityLabel='Previous week'
          onPress={() => setOffset((value) => value - 1)}
        />
        <Stack.Toolbar.Button
          icon={toolbarIcons.next}
          accessibilityLabel='Next week'
          disabled={offset === 0}
          onPress={() => setOffset((value) => Math.min(0, value + 1))}
        />
      </Stack.Toolbar>
      <Stack.Toolbar placement='left'>
        <Stack.Toolbar.Button
          icon={toolbarIcons.today}
          accessibilityLabel='Go to this week'
          hidden={offset === 0}
          onPress={() => setOffset(0)}
        />
      </Stack.Toolbar>

      <ScrollView
        className='bg-background'
        contentInsetAdjustmentBehavior='automatic'
        contentContainerClassName='px-4 pt-6 pb-8 gap-6 w-full max-w-[640px] self-center'
      >
        <Text className='font-semibold text-muted'>{formatRange(start, addDays(start, 6))}</Text>

        <View className='flex-row gap-3'>
          <Stat value={percent} suffix='%' label='On track' />
          <Stat value={perfectDays} label={perfectDays === 1 ? 'Perfect day' : 'Perfect days'} />
          <Stat
            value={longest?.best ?? 0}
            // shortStreak gives "12d"; the ticker rolls the 12 and keeps the "d".
            suffix={longest ? shortStreak(longest.habit, longest.best).slice(String(longest.best).length) : undefined}
            label='Best streak'
          />
        </View>

        {top ? (
          <View className='flex-row items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3'>
            <SymbolView
              name={top.habit.kind === 'quit' ? { ios: 'shield.fill', android: 'shield' } : { ios: 'flame.fill', android: 'local_fire_department' }}
              tintColor={colors.warning}
              size={24}
            />
            <Text className='flex-1 text-[15px] text-foreground'>
              <Text className='font-semibold'>{top.habit.name}</Text>
              {top.habit.kind === 'quit' && top.habit.target === 0
                ? ` is ${describeStreak(top.habit, top.current)} clean`
                : ` is on a ${describeStreak(top.habit, top.current)} streak`}
            </Text>
          </View>
        ) : null}

        {habits.length === 0 ? (
          <View className='items-center gap-3 rounded-2xl border border-border bg-surface px-6 py-10'>
            <Text className='text-base font-semibold text-foreground'>No habits yet</Text>
            <Text className='text-sm text-muted text-center'>Your week fills in as you log habits.</Text>
            <Button className='self-center' onPress={() => router.push('/habit-form')}>Add a habit</Button>
          </View>
        ) : (
          <>
            <HabitGrid title='Building' habits={building} days={days} today={today} weekStartsOn={weekStartsOn} />
            <HabitGrid title='Quitting' habits={quitting} days={days} today={today} weekStartsOn={weekStartsOn} />
            <Text className='-mt-3 text-xs text-muted text-center'>Tap a day to log it, long press to skip or clear it. Tap a name for details.</Text>

            <View className='gap-2'>
              <Text className='font-semibold ms-2 text-muted'>Patterns</Text>
              {patterns.length > 0 ? (
                patterns.map((insight) => <InsightCard key={insight.id} {...insight} />)
              ) : (
                <InsightCard
                  headline='Patterns appear as you log'
                  detail='After a couple of weeks, this shows which habits help each other and which days are hardest.'
                  icon={{ ios: 'sparkles', android: 'auto_awesome' }}
                />
              )}
              {hidden > 0 ? (
                <ProCard
                  feature='insights'
                  headline={hidden === 1 ? '1 more pattern found' : `${hidden} more patterns found`}
                  detail='See them all with Pro'
                />
              ) : null}
            </View>

            <View className='flex-row gap-3'>
              <LinkCard
                icon={{ ios: 'calendar.badge.checkmark', android: 'event_available' }}
                title='Week in review'
                caption='How last week went'
                onPress={() => router.push('/review')}
              />
              <LinkCard
                icon={{ ios: 'circle.hexagongrid.fill', android: 'grid_view' }}
                title='Your year'
                caption='A ring for every week'
                onPress={() => router.push('/year')}
              />
            </View>
          </>
        )}
      </ScrollView>
    </>
  )
}
