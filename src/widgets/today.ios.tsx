import { Button, Gauge, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import {
  buttonStyle,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  gaugeStyle,
  lineLimit,
  monospacedDigit,
  padding,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { TodayWidgetProps, WidgetHabit } from './types'

/**
 * Today's habits on the Home and Lock Screen. Tapping a habit logs it right in
 * the widget (iOS 17+), without opening the app. The tap is queued in the
 * widget's props, and the app applies it the next time it runs.
 *
 * This function runs in the widget's own runtime: it can use Expo UI
 * components and modifiers by their exact names, but nothing else from the app.
 */
function TodayWidgetLayout(props: TodayWidgetProps, environment: WidgetEnvironment) {
  'widget'
  const family = environment.widgetFamily ?? 'systemMedium'
  const dark = environment.colorScheme === 'dark'
  const secondary = { type: 'hierarchical', style: 'secondary' } as const
  const due = props.habits.filter((habit) => !habit.skipped)
  const done = due.filter((habit) => habit.done).length
  const total = due.length
  const next = props.habits.find((habit) => !habit.quit && !habit.skipped && !habit.done)

  // A tap adds one toward the goal, or marks the day done, and queues itself for the app.
  const log = (id: string) => () => {
    const seq = props.seq + 1
    const habits = props.habits.map((habit) => {
      if (habit.id !== id || habit.mode === 'none') return habit
      const value = habit.value + 1
      const reached = habit.mode === 'mark' || value >= habit.target
      return { ...habit, value, done: reached, mode: reached ? 'none' : habit.mode }
    })
    return { habits, seq, taps: props.taps.concat([seq + '|' + id + '|' + props.day]) }
  }

  const ring = (size: number) => (
    <Gauge
      value={total === 0 ? 0 : done / total}
      currentValueLabel={<Text modifiers={[font({ size: size * 0.3, weight: 'bold', design: 'rounded' }), monospacedDigit()]}>{done + '/' + total}</Text>}
      modifiers={[gaugeStyle('circularCapacity'), tint(props.tint), frame({ width: size, height: size })]}
    />
  )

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
    const icon = habit.skipped
      ? 'forward.end.circle'
      : habit.quit
        ? habit.done
          ? 'shield.fill'
          : 'exclamationmark.shield.fill'
        : habit.done
          ? 'checkmark.circle.fill'
          : 'circle'
    const content = (
      <HStack spacing={8}>
        <Image
          systemName={icon as never}
          size={17}
          color={habit.skipped ? 'gray' : habit.quit && !habit.done ? 'red' : habit.done || habit.quit ? props.tint : 'gray'}
        />
        <Text modifiers={[font({ textStyle: 'subheadline', weight: 'medium' }), lineLimit(1)]}>{habit.name}</Text>
        <Spacer />
        <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary), monospacedDigit()]}>{status}</Text>
      </HStack>
    )
    if (habit.mode === 'none') {
      return (
        <HStack key={habit.id} modifiers={[widgetURL(habit.url)]}>
          {content}
        </HStack>
      )
    }
    return (
      <Button key={habit.id} target={habit.id} onPress={log(habit.id)} modifiers={[buttonStyle('plain')]}>
        {content}
      </Button>
    )
  }

  const empty = (
    <Text modifiers={[font({ textStyle: 'footnote' }), foregroundStyle(secondary)]}>Add a habit in the app to see it here.</Text>
  )

  if (family === 'accessoryCircular') {
    return (
      <Gauge
        value={total === 0 ? 0 : done / total}
        currentValueLabel={<Text modifiers={[monospacedDigit()]}>{done + '/' + total}</Text>}
        modifiers={[gaugeStyle('circularCapacity'), widgetURL('bendwell://')]}
      />
    )
  }

  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment='leading' spacing={1} modifiers={[widgetURL('bendwell://')]}>
        <Text modifiers={[font({ textStyle: 'headline' })]}>{done + ' of ' + total + ' done'}</Text>
        <Text modifiers={[font({ textStyle: 'caption' }), lineLimit(1)]}>{next ? 'Next: ' + next.name : 'All done today'}</Text>
      </VStack>
    )
  }

  if (family === 'accessoryInline') {
    return <Text>{done + '/' + total + ' habits' + (next ? ' · ' + next.name : '')}</Text>
  }

  const background = containerBackground(dark ? '#1c1c1e' : '#ffffff', 'widget')
  const list = props.habits

  if (family === 'systemSmall') {
    return (
      <VStack alignment='leading' spacing={6} modifiers={[background, widgetURL('bendwell://')]}>
        <HStack>
          {ring(46)}
          <Spacer />
        </HStack>
        <Spacer />
        {list.length === 0 ? empty : list.slice(0, 2).map(row)}
      </VStack>
    )
  }

  if (family === 'systemMedium') {
    return (
      <HStack spacing={14} modifiers={[background, widgetURL('bendwell://')]}>
        <VStack spacing={6}>
          {ring(64)}
          <Text modifiers={[font({ textStyle: 'caption', weight: 'semibold' }), foregroundStyle(secondary)]}>Today</Text>
        </VStack>
        <VStack alignment='leading' spacing={7}>
          {list.length === 0 ? empty : list.slice(0, 4).map(row)}
          <Spacer />
        </VStack>
      </HStack>
    )
  }

  return (
    <VStack alignment='leading' spacing={9} modifiers={[background, widgetURL('bendwell://'), padding({ vertical: 4 })]}>
      <HStack spacing={12}>
        {ring(52)}
        <VStack alignment='leading' spacing={1}>
          <Text modifiers={[font({ textStyle: 'headline' })]}>Today</Text>
          <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(secondary)]}>
            {total === 0 ? 'Nothing due' : done === total ? 'All done' : total - done + ' to go'}
          </Text>
        </VStack>
        <Spacer />
      </HStack>
      {list.length === 0 ? empty : list.slice(0, 8).map(row)}
      <Spacer />
    </VStack>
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
