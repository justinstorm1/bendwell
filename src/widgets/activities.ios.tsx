import { Gauge, HStack, Image, Spacer, Text, VStack } from '@expo/ui/swift-ui'
import { font, foregroundStyle, frame, gaugeStyle, lineLimit, monospacedDigit, padding, tint } from '@expo/ui/swift-ui/modifiers'
import { createLiveActivity } from 'expo-widgets'
import type { TodayActivityProps, UrgeActivityProps } from './types'

/**
 * Today's progress on the Lock Screen and in the Dynamic Island: a ring of
 * habits done, and what's next. Runs in the widget runtime, like the widget.
 */
function TodayActivityLayout(props: TodayActivityProps) {
  'widget'
  const secondary = { type: 'hierarchical', style: 'secondary' } as const
  const value = props.total === 0 ? 0 : props.done / props.total
  const count = props.done + '/' + props.total
  const ring = (size: number) => (
    <Gauge
      value={value}
      currentValueLabel={<Text modifiers={[font({ size: size * 0.3, weight: 'bold', design: 'rounded' }), monospacedDigit()]}>{count}</Text>}
      modifiers={[gaugeStyle('circularCapacity'), tint(props.tint), frame({ width: size, height: size })]}
    />
  )
  const caption = props.next ? 'Next: ' + props.next : 'Everything done today'

  return {
    banner: (
      <HStack spacing={14} modifiers={[padding({ all: 16 })]}>
        {ring(52)}
        <VStack alignment='leading' spacing={2}>
          <Text modifiers={[font({ textStyle: 'headline' })]}>{props.done + ' of ' + props.total + ' habits done'}</Text>
          <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary), lineLimit(1)]}>{caption}</Text>
        </VStack>
        <Spacer />
      </HStack>
    ),
    compactLeading: <Image systemName='checkmark.circle.fill' color={props.tint} size={16} />,
    compactTrailing: <Text modifiers={[font({ textStyle: 'caption', weight: 'semibold' }), monospacedDigit()]}>{count}</Text>,
    minimal: (
      <Gauge value={value} modifiers={[gaugeStyle('circularCapacity'), tint(props.tint)]}>
        <Text>{count}</Text>
      </Gauge>
    ),
    expandedLeading: ring(44),
    expandedTrailing: (
      <Text modifiers={[font({ textStyle: 'title3', weight: 'bold' }), monospacedDigit()]}>{count}</Text>
    ),
    expandedBottom: (
      <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary), lineLimit(1)]}>{caption}</Text>
    ),
  }
}

/** The 90-second craving timer, counting down on the Lock Screen and in the Dynamic Island. */
function UrgeActivityLayout(props: UrgeActivityProps) {
  'widget'
  const secondary = { type: 'hierarchical', style: 'secondary' } as const
  const ends = new Date(props.endsAt)
  const timer = (style: 'title' | 'caption') => (
    <Text date={ends} dateStyle='timer' modifiers={[font({ textStyle: style, weight: 'bold' }), monospacedDigit(), tint(props.tint)]} />
  )

  return {
    banner: (
      <HStack spacing={14} modifiers={[padding({ all: 16 })]}>
        <Image systemName='wind' color={props.tint} size={28} />
        <VStack alignment='leading' spacing={2}>
          <Text modifiers={[font({ textStyle: 'headline' })]}>Riding out a craving</Text>
          <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary), lineLimit(1)]}>
            {props.habit + ': breathe in for 4, out for 6'}
          </Text>
        </VStack>
        <Spacer />
        {timer('title')}
      </HStack>
    ),
    compactLeading: <Image systemName='wind' color={props.tint} size={14} />,
    compactTrailing: timer('caption'),
    minimal: <Image systemName='wind' color={props.tint} size={14} />,
    expandedLeading: <Image systemName='wind' color={props.tint} size={24} />,
    expandedTrailing: timer('title'),
    expandedBottom: (
      <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(secondary)]}>This craving will pass. Breathe with it.</Text>
    ),
  }
}

export const TodayActivity = createLiveActivity<TodayActivityProps>('TodayActivity', TodayActivityLayout)
export const UrgeActivity = createLiveActivity<UrgeActivityProps>('UrgeActivity', UrgeActivityLayout)
