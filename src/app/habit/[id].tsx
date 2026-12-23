import { Button } from '@/components/button'
import { HabitRing } from '@/components/habit-ring'
import { Input } from '@/components/input'
import { NumberTicker } from '@/components/number'
import { useColors } from '@/hooks/use-colors'
import { useToday } from '@/hooks/use-today'
import { setAmount, toggleSkip, toggleSmall } from '@/lib/check-off'
import { addDays, type DateKey, formatDay, fromKey, startOfWeek, toKey, type WeekStart, weekDays } from '@/lib/dates'
import { HabitIcon } from '@/components/habit-icon'
import { HEALTH_METRICS, HEALTH_SOURCE } from '@/lib/health'
import {
  activeOn,
  countOn,
  describeBent,
  describeGoal,
  goalOn,
  hasSmall,
  streakUnit,
  type Habit,
  isDaily,
  isDoneOn,
  isLowDay,
  isSkipped,
  MISS_REASONS,
  missedOn,
  onlySmallOn,
  periodToDate,
  smallReached,
  streakInfo,
} from '@/lib/habits'
import { setMissReason, useHabits, useSettings } from '@/lib/store'
import { toolbarIcons } from '@/lib/toolbar-icons'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { type ReactNode, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'

const HISTORY_WEEKS = 5

function formatAmount(value: number) {
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 })
}

/**
 * A rolling number from beUI. The ticker rounds to whole numbers, so amounts
 * go in as hundredths and come back out with their decimals, such as 2.5 km.
 */
function Amount({ value, className, suffix, center }: { value: number; className: string; suffix?: string; center?: boolean }) {
  return (
    <NumberTicker
      value={Math.round(value * 100)}
      format={(hundredths) => formatAmount(hundredths / 100)}
      suffix={suffix}
      className={className}
      style={center ? { alignSelf: 'center' } : undefined}
    />
  )
}

function periodWord(habit: Habit) {
  const { every, unit } = habit.frequency
  return every === 1 ? `this ${unit}` : 'this period'
}

function dayLabel(day: DateKey, today: DateKey) {
  if (day === today) return 'Today'
  if (day === toKey(addDays(fromKey(today), -1))) return 'Yesterday'
  return formatDay(day, { weekday: 'long', month: 'short', day: 'numeric' })
}

/** The day inside a sentence: "today", "yesterday", or "Monday, Dec 14". */
function dayPhrase(day: DateKey, today: DateKey) {
  const label = dayLabel(day, today)
  return label === 'Today' || label === 'Yesterday' ? label.toLowerCase() : label
}

const STAT_TEXT = 'text-xl font-bold text-foreground'

function StatCard({ value, label }: { value: ReactNode; label: string }) {
  return (
    <View className='flex-1 gap-0.5 rounded-2xl border border-border bg-surface px-4 py-3'>
      {typeof value === 'string' ? (
        <Text className={STAT_TEXT} numberOfLines={1}>
          {value}
        </Text>
      ) : (
        value
      )}
      <Text className='text-xs font-medium text-muted'>{label}</Text>
    </View>
  )
}

function RoundButton({
  icon,
  label,
  onPress,
  disabled,
  filled,
}: {
  icon: { ios: 'minus' | 'plus'; android: 'remove' | 'add' }
  label: string
  onPress: () => void
  disabled?: boolean
  filled?: boolean
}) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole='button'
      accessibilityLabel={label}
      className={`size-16 items-center justify-center rounded-full active:opacity-70 ${filled ? 'bg-primary' : 'border border-border bg-surface'} ${disabled ? 'opacity-30' : ''}`}
    >
      <SymbolView name={icon} size={24} weight='semibold' tintColor={filled ? '#ffffff' : colors.foreground} />
    </Pressable>
  )
}

/** The last few weeks, a dot per day. Tapping a day switches to it. */
function History({
  habit,
  day,
  today,
  weekStartsOn,
  onSelect,
}: {
  habit: Habit
  day: DateKey
  today: DateKey
  weekStartsOn: WeekStart
  onSelect: (day: DateKey) => void
}) {
  const firstWeek = addDays(startOfWeek(fromKey(today), weekStartsOn), -(HISTORY_WEEKS - 1) * 7)
  const weeks = Array.from({ length: HISTORY_WEEKS }, (_, i) => weekDays(addDays(firstWeek, i * 7)).map(toKey))

  return (
    <View className='gap-2 rounded-2xl border border-border bg-surface p-4'>
      <View className='flex-row justify-between'>
        {weeks[0].map((key) => (
          <Text key={key} className='w-9 text-center text-xs font-medium text-muted'>
            {fromKey(key).toLocaleDateString(undefined, { weekday: 'narrow' })}
          </Text>
        ))}
      </View>
      {weeks.map((week) => (
        <View key={week[0]} className='flex-row justify-between'>
          {week.map((key) => {
            const future = key > today
            const count = countOn(habit, key)
            const started = activeOn(habit, key)
            const done = isDoneOn(habit, key, weekStartsOn)
            const skipped = isSkipped(habit, key)
            let fill = 'bg-background'
            let text = 'text-muted'
            if (!future && started) {
              if (skipped) {
                fill = 'border border-dashed border-border-strong'
                text = 'text-muted'
              } else if (habit.kind === 'quit') {
                fill = count > 0 ? (done ? 'bg-warning' : 'bg-destructive') : 'bg-success/15'
                text = count > 0 ? 'text-white' : 'text-foreground'
              } else if ((count > 0 && (!isDaily(habit) || count >= habit.target)) || (done && isDaily(habit))) {
                fill = 'bg-primary'
                text = 'text-on-primary'
              } else if (count > 0 || done || onlySmallOn(habit, key)) {
                fill = 'bg-primary/20'
                text = 'text-foreground'
              } else {
                text = 'text-foreground'
              }
            }
            return (
              <Pressable
                key={key}
                disabled={future}
                onPress={() => onSelect(key)}
                accessibilityRole='button'
                accessibilityState={{ selected: key === day, disabled: future }}
                accessibilityLabel={`${formatDay(key, { weekday: 'long', month: 'long', day: 'numeric' })}, ${skipped ? 'skipped' : `${formatAmount(count)} ${habit.unit}`}`}
                className={`size-9 items-center justify-center rounded-full ${fill} ${key === day ? 'border-2 border-foreground' : ''} ${future ? 'opacity-30' : ''}`}
              >
                <Text className={`text-xs font-semibold ${text}`}>{fromKey(key).getDate()}</Text>
              </Pressable>
            )
          })}
        </View>
      ))}
    </View>
  )
}

/** "Did the small version": for the day's goal on a low day, a fallback on others. */
function SmallVersionButton({ habit, day }: { habit: Habit; day: DateKey }) {
  const colors = useColors()
  if (!habit.small) return null
  // The full goal makes the small version beside the point.
  if (countOn(habit, day) >= habit.target) return null
  const reached = smallReached(habit, day)
  // Amounts already past the small version go down with the minus button instead.
  const locked = reached && habit.target > 1
  return (
    <Pressable
      onPress={() => toggleSmall(habit, day)}
      disabled={locked}
      accessibilityRole='button'
      accessibilityState={{ selected: reached }}
      accessibilityHint={isLowDay(day) ? 'On a low-energy day this counts in full' : 'Keeps your streak bent, not broken'}
      className={`flex-row items-center gap-3 rounded-2xl px-4 py-3 active:opacity-70 ${reached ? 'bg-success/15' : 'border border-border bg-surface'}`}
    >
      <SymbolView name={{ ios: reached ? 'leaf.fill' : 'leaf', android: 'eco' }} size={20} tintColor={reached ? colors.foreground : colors.muted} />
      <View className='flex-1'>
        <Text className='text-[15px] font-medium text-foreground'>
          {reached ? `Small version done: ${habit.small.label}` : `Do the small version: ${habit.small.label}`}
        </Text>
        <Text className='text-xs text-muted'>
          {isLowDay(day) ? 'Low-energy day: it counts in full.' : 'Not the full goal, but your streak bends instead of breaking.'}
          {reached && !locked ? ' Tap to undo.' : ''}
        </Text>
      </View>
    </Pressable>
  )
}

export default function HabitScreen() {
  const { id, day: dayParam } = useLocalSearchParams<{ id: string; day?: string }>()
  const habits = useHabits()
  const habit = habits.find((item) => item.id === id)
  const { weekStartsOn } = useSettings()
  const colors = useColors()
  const today = useToday()
  const [picked, setPicked] = useState<DateKey | null>(dayParam && dayParam < today ? dayParam : null)
  const day = picked ?? today
  const select = (key: DateKey) => setPicked(key >= today ? null : key)
  const [custom, setCustom] = useState('')

  if (!habit) {
    return (
      <View className='flex-1 items-center justify-center gap-3 bg-background p-6'>
        <Stack.Screen options={{ headerTitle: '' }} />
        <Text className='text-base font-semibold text-foreground'>This habit was deleted</Text>
        <Button className='self-center' variant='outline' onPress={() => router.back()}>Go back</Button>
      </View>
    )
  }

  const quit = habit.kind === 'quit'
  const count = countOn(habit, day)
  const daily = isDaily(habit)
  const periodTotal = periodToDate(habit, day, weekStartsOn)
  const { current: streak, best, state, comebacks } = streakInfo(habit, today, weekStartsOn)
  const urges = Object.values(habit.urges).reduce((sum, value) => sum + value, 0)
  const total = Object.values(habit.log).reduce((sum, value) => sum + value, 0)
  const unit = habit.unit || 'times'

  // The ring's middle: the day for daily habits, the period so far otherwise.
  const ringValue = daily ? count : periodTotal
  const skipped = isSkipped(habit, day)
  const ringCaption = skipped
    ? 'skipped'
    : quit
    ? habit.target === 0
      ? count === 0
        ? 'clean'
        : `${unit} logged`
      : `of ${formatAmount(habit.target)} ${unit} allowed ${periodWord(habit)}`
    : daily
      ? `of ${formatAmount(goalOn(habit, day))} ${unit}${hasSmall(habit) && isLowDay(day) ? ' · low day' : ''}`
      : `of ${formatAmount(habit.target)} ${unit} ${periodWord(habit)}`

  const customAmount = Number(custom.replace(',', '.'))
  const customValid = custom.trim() !== '' && Number.isFinite(customAmount) && customAmount > 0

  const change = (delta: number) => setAmount(habit, day, Math.max(0, count + delta))
  // Habits filled in from Health move in that measurement's steps, such as 500 steps.
  const linked = habit.kind === 'build' ? HEALTH_METRICS.find((item) => item.metric === habit.health) : undefined
  const step = linked?.step ?? 1
  const stepLabel = step === 1 ? `one ${unit}` : `${formatAmount(step)} ${unit}`

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: habit.name,
          headerTitleStyle: { color: colors.foreground },
          headerBackButtonDisplayMode: 'minimal',
        }}
      />
      <Stack.Toolbar placement='right'>
        <Stack.Toolbar.Button
          icon={toolbarIcons.edit}
          accessibilityLabel='Edit habit'
          onPress={() => router.push({ pathname: '/habit-form', params: { id: habit.id } })}
        />
      </Stack.Toolbar>

      <KeyboardAwareScrollView
        bottomOffset={24}
        // Not a core component, so Uniwind classes don't reach it: plain styles.
        style={{ backgroundColor: colors.background }}
        contentContainerStyle={{ gap: 24, padding: 16, paddingBottom: 40, width: '100%', maxWidth: 640, alignSelf: 'center' }}
        contentInsetAdjustmentBehavior='automatic'
        keyboardShouldPersistTaps='handled'
        keyboardDismissMode='interactive'
      >
        <View className='flex-row items-center justify-between'>
          <Pressable
            onPress={() => select(toKey(addDays(fromKey(day), -1)))}
            accessibilityRole='button'
            accessibilityLabel='Previous day'
            hitSlop={8}
            className='size-11 items-center justify-center rounded-full bg-surface active:opacity-70'
          >
            <SymbolView name={{ ios: 'chevron.left', android: 'chevron_left' }} size={16} tintColor={colors.foreground} />
          </Pressable>
          <View className='items-center'>
            <Text className='text-base font-semibold text-foreground'>{dayLabel(day, today)}</Text>
            <Text className='text-xs text-muted'>{habit.anchor ? `${habit.anchor} · ${describeGoal(habit)}` : describeGoal(habit)}</Text>
          </View>
          <Pressable
            onPress={() => select(toKey(addDays(fromKey(day), 1)))}
            disabled={day >= today}
            accessibilityRole='button'
            accessibilityLabel='Next day'
            hitSlop={8}
            className={`size-11 items-center justify-center rounded-full bg-surface active:opacity-70 ${day >= today ? 'opacity-30' : ''}`}
          >
            <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} size={16} tintColor={colors.foreground} />
          </Pressable>
        </View>

        <View className='items-center gap-3'>
          <HabitRing habit={habit} day={day} weekStartsOn={weekStartsOn} size={208} thickness={14}>
            <View className='items-center px-8'>
              <HabitIcon icon={habit.icon} size={22} color={colors.muted} style={{ marginBottom: 8 }} />
              <Amount value={ringValue} className='text-5xl font-bold text-foreground' center />
              <Text className='text-center text-sm text-muted'>{ringCaption}</Text>
            </View>
          </HabitRing>
          {habit.quickAdds?.length ? (
            <View className='flex-row flex-wrap justify-center gap-2'>
              {habit.quickAdds.map((amount) => (
                <Pressable
                  key={amount}
                  onPress={() => change(amount)}
                  accessibilityRole='button'
                  accessibilityLabel={`Add ${formatAmount(amount)} ${unit}`}
                  className='rounded-full bg-primary/15 px-4 py-2 active:opacity-70'
                >
                  <Text className='text-[15px] font-semibold text-primary' style={{ fontVariant: ['tabular-nums'] }}>
                    +{formatAmount(amount)} {unit}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </View>

        {state === 'bent' && day === today ? (
          <View className='flex-row items-center gap-3 rounded-2xl bg-warning/15 px-4 py-3' accessibilityRole='summary'>
            <SymbolView name={{ ios: 'flame', android: 'local_fire_department' }} size={20} tintColor={colors.warning} />
            <Text className='flex-1 text-sm font-medium text-foreground'>{describeBent(habit)}</Text>
          </View>
        ) : null}

        {quit ? (
          <Button onPress={() => router.push({ pathname: '/urge/[id]', params: { id: habit.id } })} variant='outline' className='self-center'>
            I’m craving it
          </Button>
        ) : null}

        <View className='flex-row items-center justify-center gap-8'>
          <RoundButton
            icon={{ ios: 'minus', android: 'remove' }}
            label={`Remove ${stepLabel}`}
            onPress={() => change(-step)}
            disabled={count === 0}
          />
          <View className='min-w-20 items-center'>
            <Amount value={count} className='text-2xl font-bold text-foreground' center />
            <Text className='text-xs text-muted'>{daily ? unit : `${unit} ${day === today ? 'today' : 'that day'}`}</Text>
          </View>
          <RoundButton icon={{ ios: 'plus', android: 'add' }} label={`Add ${stepLabel}`} onPress={() => change(step)} filled />
        </View>
        {linked ? (
          <Text className='-mt-2 text-center text-xs text-muted'>Filled in from {HEALTH_SOURCE} when you open the app.</Text>
        ) : null}

        {hasSmall(habit) && !skipped ? (
          <SmallVersionButton habit={habit} day={day} />
        ) : null}

        {missedOn(habit, day, today, weekStartsOn) ? (
          <View className='gap-2 rounded-2xl border border-border bg-surface p-4'>
            <Text className='text-sm font-medium text-foreground'>What got in the way?</Text>
            <View className='flex-row flex-wrap gap-2'>
              {MISS_REASONS.map((reason) => {
                const chosen = habit.missReasons?.[day] === reason.id
                return (
                  <Pressable
                    key={reason.id}
                    onPress={() => setMissReason(habit.id, day, chosen ? undefined : reason.id)}
                    accessibilityRole='button'
                    accessibilityState={{ selected: chosen }}
                    className={`rounded-full px-3 py-1.5 active:opacity-70 ${chosen ? 'bg-primary' : 'border border-border bg-background'}`}
                  >
                    <Text className={`text-sm font-medium ${chosen ? 'text-on-primary' : 'text-foreground'}`}>{reason.label}</Text>
                  </Pressable>
                )
              })}
            </View>
          </View>
        ) : null}

        {/* A day off neither keeps nor breaks the streak. */}
        <Pressable
          onPress={() => toggleSkip(habit, day)}
          accessibilityRole='button'
          accessibilityHint='A skipped day doesn’t count for or against your streak'
          className={`flex-row items-center gap-2 self-center rounded-full px-4 py-2 active:opacity-70 ${skipped ? 'bg-warning/15' : 'border border-border bg-surface'}`}
        >
          <SymbolView
            name={skipped ? { ios: 'arrow.uturn.backward', android: 'undo' } : { ios: 'forward.end.fill', android: 'skip_next' }}
            size={13}
            tintColor={skipped ? colors.warning : colors.muted}
          />
          <Text className='text-sm font-semibold text-foreground'>
            {skipped ? `Skipped ${dayPhrase(day, today)} · Undo` : `Skip ${dayPhrase(day, today)}`}
          </Text>
        </Pressable>

        <View className='gap-3 rounded-2xl border border-border bg-surface p-4'>
          <Text className='text-sm font-medium text-foreground'>{quit ? 'Log a different amount' : 'Add or remove an amount'}</Text>
          <Input
            placeholder={`Amount in ${unit}`}
            value={custom}
            onChangeText={setCustom}
            keyboardType='decimal-pad'
            returnKeyType='done'
            accessibilityLabel={`Amount in ${unit}`}
          />
          <View className='flex-row gap-3'>
            <Button
              className='flex-1'
              variant='outline'
              disabled={!customValid || count === 0}
              onPress={() => {
                change(-customAmount)
                setCustom('')
              }}
            >
              Remove
            </Button>
            <Button
              className='flex-1'
              disabled={!customValid}
              onPress={() => {
                change(customAmount)
                setCustom('')
              }}
            >
              Add
            </Button>
          </View>
          {count > 0 ? (
            <Pressable onPress={() => setAmount(habit, day, 0)} accessibilityRole='button' className='items-center py-1 active:opacity-60'>
              <Text className='text-sm font-semibold text-destructive'>Clear {dayPhrase(day, today)}</Text>
            </Pressable>
          ) : null}
        </View>

        <View className='flex-row gap-3'>
          <StatCard
            value={<Amount value={streak} suffix={streakUnit(habit, streak)} className={STAT_TEXT} />}
            label={quit && habit.target === 0 ? 'Clean streak' : 'Current streak'}
          />
          <StatCard value={<Amount value={best} suffix={streakUnit(habit, best)} className={STAT_TEXT} />} label='Best streak' />
        </View>
        <View className='flex-row gap-3'>
          <StatCard value={<Amount value={total} className={STAT_TEXT} />} label={quit ? `Total ${unit} logged` : `Total ${unit}`} />
          {/* Getting back on track after a miss counts as a win of its own. */}
          <StatCard value={<Amount value={comebacks} className={STAT_TEXT} />} label='Comebacks' />
        </View>
        <View className='flex-row gap-3'>
          {quit ? <StatCard value={<Amount value={urges} className={STAT_TEXT} />} label='Urges beaten' /> : null}
          <StatCard
            value={formatDay(habit.since, { month: 'short', day: 'numeric' })}
            label='Started'
          />
        </View>

        <View className='gap-2'>
          <Text className='ms-2 font-semibold text-muted'>Last {HISTORY_WEEKS} weeks</Text>
          <History habit={habit} day={day} today={today} weekStartsOn={weekStartsOn} onSelect={select} />
        </View>

        <Pressable
          onPress={() => router.push({ pathname: '/automations', params: { id: habit.id } })}
          accessibilityRole='button'
          className='flex-row items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 active:opacity-70'
        >
          <SymbolView name={{ ios: 'wave.3.right', android: 'nfc' }} size={18} tintColor={colors.primary} />
          <View className='flex-1'>
            <Text className='text-[15px] font-medium text-foreground'>Cues and tags</Text>
            <Text className='text-xs text-muted'>Get reminded after a routine, or log with an NFC tag</Text>
          </View>
          <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} size={13} tintColor={colors.muted} />
        </Pressable>

        {habit.note ? (
          <View className='gap-1 rounded-2xl border border-border bg-surface p-4'>
            <Text className='text-xs font-medium text-muted'>Note</Text>
            <Text className='text-[15px] text-foreground'>{habit.note}</Text>
          </View>
        ) : null}
      </KeyboardAwareScrollView>
    </>
  )
}
