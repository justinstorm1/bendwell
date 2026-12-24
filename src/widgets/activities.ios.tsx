import { Gauge, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { font, foregroundStyle, frame, gaugeStyle, lineLimit, monospacedDigit, multilineTextAlignment, padding, scaleEffect, tint } from '@expo/ui/swift-ui/modifiers'
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets'
import type { TodayActivityProps, UrgeActivityProps } from './types'

/**
 * Today's progress on the Lock Screen and in the Dynamic Island: a ring of
 * habits done, and what's next. Runs in the widget runtime, like the widget.
 */
function TodayActivityLayout(props: TodayActivityProps, environment: LiveActivityEnvironment) {
  'widget'
  const secondary = { type: 'hierarchical', style: 'secondary' } as const
  const count = props.done + '/' + props.total
  // Past midnight the numbers are yesterday's until the app is opened again.
  const yesterday = environment.isStale === true
  const value = yesterday || props.total === 0 ? 0 : props.done / props.total
  const left = props.total - props.done
  // The system always draws this gauge 58 points wide, so smaller ones are scaled.
  const ring = (size: number) => (
    <Gauge
      value={value}
      currentValueLabel={
        // The minimal island is too small for numbers.
        yesterday || size < 30 ? (
          <Image systemName={yesterday ? 'sunrise.fill' : 'checkmark'} color={props.tint} size={22} />
        ) : (
          <Text modifiers={[font({ size: 17, weight: 'bold', design: 'rounded' }), monospacedDigit()]}>{count}</Text>
        )
      }
      modifiers={[gaugeStyle('circularCapacity'), tint(props.tint), scaleEffect(size / 58), frame({ width: size, height: size })]}
    />
  )
  const title = yesterday ? 'A new day' : props.done + ' of ' + props.total + ' habits done'
  const caption = yesterday ? 'Open Bendwell to start it' : props.next ? 'Next: ' + props.next : left > 0 ? left + ' over the limit' : 'Everything done today'

  return {
    banner: (
      <HStack spacing={14} modifiers={[padding({ all: 16 })]}>
        {ring(52)}
        <VStack alignment='leading' spacing={2}>
          <Text modifiers={[font({ textStyle: 'headline' })]}>{title}</Text>
          <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary), lineLimit(1)]}>{caption}</Text>
        </VStack>
        <Spacer />
      </HStack>
    ),
    // Apple Watch's Smart Stack and CarPlay.
    bannerSmall: (
      <HStack spacing={8} modifiers={[padding({ all: 8 })]}>
        {ring(36)}
        <Text modifiers={[font({ textStyle: 'footnote', weight: 'semibold' }), lineLimit(2)]}>{caption}</Text>
        <Spacer />
      </HStack>
    ),
    compactLeading: <Image systemName={yesterday ? 'sunrise.fill' : 'checkmark.circle.fill'} color={props.tint} size={16} />,
    compactTrailing: (
      <Text modifiers={[font({ textStyle: 'caption', weight: 'semibold' }), monospacedDigit()]}>{yesterday ? 'New day' : count}</Text>
    ),
    minimal: ring(24),
    // The island's round corners cut off anything right at the edge.
    expandedLeading: ring(44),
    expandedTrailing: (
      <Text modifiers={[font({ textStyle: 'headline' }), monospacedDigit(), padding({ trailing: 8 })]}>{yesterday ? 'New day' : left === 0 ? 'Done' : props.next ? left + ' left' : count}</Text>
    ),
    expandedBottom: (
      <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary), lineLimit(1)]}>{caption}</Text>
    ),
  }
}

/** The 90-second craving timer, counting down on the Lock Screen and in the Dynamic Island. */
function UrgeActivityLayout(props: UrgeActivityProps, environment: LiveActivityEnvironment) {
  'widget'
  const secondary = { type: 'hierarchical', style: 'secondary' } as const
  // The system redraws this when the timer runs out, even with the app closed.
  const finished = environment.isStale === true
  // An interval stops at 0:00; a plain date would go on counting up. Timers
  // take all the width there is, so each needs one of its own.
  const timer = (style: 'title' | 'caption', width: number) =>
    finished ? (
      <Image systemName='checkmark.circle.fill' color={props.tint} size={style === 'title' ? 24 : 16} />
    ) : (
      <Text
        timerInterval={{ lower: new Date(props.startedAt), upper: new Date(props.endsAt) }}
        modifiers={[
          font({ textStyle: style, weight: 'bold' }),
          monospacedDigit(),
          multilineTextAlignment('trailing'),
          frame({ width, alignment: 'trailing' }),
        ]}
      />
    )
  const title = finished ? 'You rode it out' : 'Riding out a craving'

  return {
    banner: (
      <HStack spacing={14} modifiers={[padding({ all: 16 })]}>
        <Image systemName='wind' color={props.tint} size={28} />
        <VStack alignment='leading' spacing={2}>
          <Text modifiers={[font({ textStyle: 'headline' })]}>{title}</Text>
          <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary), lineLimit(2)]}>
            {props.habit + (finished ? ': that craving has passed' : ': breathe in for 4, out for 6')}
          </Text>
        </VStack>
        <Spacer />
        {timer('title', 80)}
      </HStack>
    ),
    // Apple Watch's Smart Stack and CarPlay.
    bannerSmall: (
      <HStack spacing={8} modifiers={[padding({ all: 8 })]}>
        <Image systemName='wind' color={props.tint} size={20} />
        <Text modifiers={[font({ textStyle: 'footnote', weight: 'semibold' }), lineLimit(2)]}>{title}</Text>
        <Spacer />
        {timer('caption', 36)}
      </HStack>
    ),
    compactLeading: <Image systemName='wind' color={props.tint} size={14} />,
    compactTrailing: timer('caption', 36),
    minimal: <Image systemName='wind' color={props.tint} size={14} />,
    expandedLeading: <Image systemName='wind' color={props.tint} size={24} />,
    expandedTrailing: timer('title', 80),
    expandedBottom: (
      <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary)]}>
        {finished ? 'You rode it out. That craving has passed.' : 'This craving will pass. Breathe with it.'}
      </Text>
    ),
  }
}

export const TodayActivity = createLiveActivity<TodayActivityProps>('TodayActivity', TodayActivityLayout)
export const UrgeActivity = createLiveActivity<UrgeActivityProps>('UrgeActivity', UrgeActivityLayout)
