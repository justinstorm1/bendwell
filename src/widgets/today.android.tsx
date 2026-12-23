import { Box, CircularProgressIndicator, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, fillMaxSize, fillMaxWidth, openURL, paddingAll, size, weight } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { TodayWidgetProps, WidgetHabit } from './types'

/**
 * Today's habits on the Android home screen. Rows open the habit in the app:
 * Android can't hand a widget tap back to the app while it's closed, so
 * logging happens there.
 *
 * Runs in the widget's own runtime: Expo UI components and modifiers only.
 */
function TodayWidgetLayout(props: TodayWidgetProps, environment: WidgetEnvironment) {
  'widget'
  const dark = environment.colorScheme === 'dark'
  const surface = dark ? '#1c1c1e' : '#ffffff'
  const text = dark ? '#ffffff' : '#111111'
  const muted = dark ? '#a1a1a6' : '#6b6b70'
  const due = props.habits.filter((habit) => !habit.skipped)
  const done = due.filter((habit) => habit.done).length
  const total = due.length
  const tall = (environment.widgetSize?.height ?? 0) > 180

  const row = (habit: WidgetHabit) => {
    const status = habit.skipped
      ? 'Skipped'
      : habit.quit
        ? habit.done
          ? 'On track'
          : 'Over'
        : habit.target > 1
          ? habit.value + '/' + habit.target
          : habit.done
            ? 'Done'
            : ''
    return (
      <Row key={habit.id} verticalAlignment='center' modifiers={[fillMaxWidth(), openURL(habit.url)]}>
        <Text color={habit.done && !habit.skipped ? props.tint : muted} style={{ fontSize: 15, fontWeight: 'bold' }}>
          {habit.skipped ? '–' : habit.quit ? (habit.done ? '✓' : '!') : habit.done ? '✓' : '○'}
        </Text>
        <Spacer modifiers={[size(8, 1)]} />
        <Text color={text} maxLines={1} style={{ fontSize: 14, fontWeight: '500' }} modifiers={[weight(1)]}>
          {habit.name}
        </Text>
        <Text color={muted} style={{ fontSize: 12 }}>
          {status}
        </Text>
      </Row>
    )
  }

  return (
    <Column modifiers={[fillMaxSize(), background(surface), paddingAll(14), openURL('bendwell://')]}>
      <Row verticalAlignment='center' modifiers={[fillMaxWidth()]}>
        <Box contentAlignment='center' modifiers={[size(44, 44)]}>
          <CircularProgressIndicator
            progress={total === 0 ? 0 : done / total}
            color={props.tint}
            trackColor={dark ? '#3a3a3c' : '#e5e5ea'}
            strokeWidth={5}
            modifiers={[size(44, 44)]}
          />
          <Text color={text} style={{ fontSize: 12, fontWeight: 'bold' }}>
            {done + '/' + total}
          </Text>
        </Box>
        <Spacer modifiers={[size(10, 1)]} />
        <Column>
          <Text color={text} style={{ fontSize: 16, fontWeight: 'bold' }}>
            Today
          </Text>
          <Text color={muted} style={{ fontSize: 12 }}>
            {total === 0 ? 'Nothing due' : done === total ? 'All done' : total - done + ' to go'}
          </Text>
        </Column>
      </Row>
      <Spacer modifiers={[size(1, 10)]} />
      {props.habits.length === 0 ? (
        <Text color={muted} style={{ fontSize: 13 }}>
          Add a habit in the app to see it here.
        </Text>
      ) : (
        <Column modifiers={[fillMaxWidth()]}>{props.habits.slice(0, tall ? 6 : 3).map(row)}</Column>
      )}
    </Column>
  )
}

export const TodayWidget = createWidget<TodayWidgetProps>('TodayWidget', TodayWidgetLayout, {
  day: '',
  habits: [],
  tint: '#ee6045',
  seq: 0,
  taps: [],
})

export default TodayWidget
