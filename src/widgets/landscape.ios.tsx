import { Capsule, Circle, Ellipse, HStack, Spacer, Text, VStack, ZStack } from '@expo/ui/swift-ui'
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  offset,
  opacity,
  rotationEffect,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { LandscapeWidgetProps } from './types'

/**
 * A small landscape for the Home Screen, drawn like the app icon: white reeds
 * and a pale sun on the app's color. Steady weeks grow the reeds; yesterday's
 * misses bend their tops, but they never fall over.
 *
 * Runs in the widget's own runtime: Expo UI components and modifiers only.
 */
function LandscapeWidgetLayout(props: LandscapeWidgetProps, environment: WidgetEnvironment) {
  'widget'
  const family = environment.widgetFamily ?? 'systemSmall'
  const W = 150
  const H = 118
  const groundY = H - 16
  // Each reed differs a little, so the row looks grown rather than drawn.
  const heights = [0.82, 1, 0.9, 1.08, 0.86, 1.04, 0.94]
  const leans = [-5, 3, -2, 5, -4, 2, -1]
  const count = Math.max(3, Math.min(7, props.reeds))
  const tall = 34 + 52 * props.growth
  const droop = 6 + props.bend * 38

  // A capsule of length `length` standing on (x, y), tilted `angle` degrees clockwise from upright.
  const stalk = (key: string, x: number, y: number, length: number, angle: number, width: number, alpha: number) => {
    const radians = (angle * Math.PI) / 180
    const cx = x + (length / 2) * Math.sin(radians)
    const cy = y - (length / 2) * Math.cos(radians)
    return (
      <Capsule
        key={key}
        modifiers={[
          foregroundStyle('#ffffff'),
          opacity(alpha),
          frame({ width, height: length }),
          rotationEffect(angle),
          offset({ x: cx - W / 2, y: cy - H / 2 }),
        ]}
      />
    )
  }

  const reeds = []
  for (let i = 0; i < count; i++) {
    const x = 26 + (98 * i) / Math.max(1, count - 1)
    const length = tall * heights[i]
    const lower = length * 0.6
    const upper = length * 0.4
    const a0 = leans[i]
    const a1 = a0 + droop
    const r0 = (a0 * Math.PI) / 180
    const r1 = (a1 * Math.PI) / 180
    // The upper part starts where the lower one ends, bent further.
    const jx = x + lower * Math.sin(r0)
    const jy = groundY - lower * Math.cos(r0)
    const tx = jx + upper * Math.sin(r1)
    const ty = jy - upper * Math.cos(r1)
    reeds.push(stalk('l' + i, x, groundY, lower, a0, 5, 1))
    reeds.push(stalk('u' + i, jx, jy, upper, a1, 4, 1))
    reeds.push(stalk('h' + i, tx - 2 * Math.sin(r1), ty + 2 * Math.cos(r1), 15, a0 + droop * 1.25, 7, 1))
  }

  const scene = (
    <ZStack modifiers={[frame({ width: W, height: H })]}>
      <Circle
        modifiers={[foregroundStyle('#ffffff'), opacity(0.45), frame({ width: 44, height: 44 }), offset({ x: 108 - W / 2, y: 30 - H / 2 })]}
      />
      {reeds}
      <Ellipse
        modifiers={[foregroundStyle('#ffffff'), opacity(0.3), frame({ width: 220, height: 34 }), offset({ x: 0, y: groundY + 12 - H / 2 })]}
      />
    </ZStack>
  )

  const background = containerBackground(props.tint, 'widget')
  const words = (
    <VStack alignment='leading' spacing={2}>
      <Text modifiers={[font({ textStyle: 'headline', weight: 'semibold' }), foregroundStyle('#ffffff'), lineLimit(1)]}>{props.headline}</Text>
      <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle('#ffffff'), opacity(0.85), lineLimit(2)]}>{props.detail}</Text>
    </VStack>
  )

  if (family === 'systemMedium') {
    return (
      <HStack spacing={12} modifiers={[background, widgetURL('bendwell://')]}>
        {scene}
        {words}
        <Spacer />
      </HStack>
    )
  }

  return (
    <VStack alignment='leading' spacing={4} modifiers={[background, widgetURL('bendwell://')]}>
      {scene}
      <Text modifiers={[font({ textStyle: 'subheadline', weight: 'semibold' }), foregroundStyle('#ffffff'), lineLimit(1)]}>{props.headline}</Text>
    </VStack>
  )
}

export const LandscapeWidget = createWidget<LandscapeWidgetProps>('LandscapeWidget', LandscapeWidgetLayout, {
  growth: 0.5,
  bend: 0,
  reeds: 5,
  headline: 'Growing steady',
  detail: 'Open Bendwell to plant your habits.',
  tint: '#ee6045',
  sun: '#f7b0a2',
  ground: '#f5a08f',
})

export default LandscapeWidget
