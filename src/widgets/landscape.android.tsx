import { Box, Column, Row, Spacer, Text } from '@expo/ui/jetpack-compose'
import { background, cornerRadius, fillMaxSize, fillMaxWidth, height, openURL, paddingAll, size, width } from '@expo/ui/jetpack-compose/modifiers'
import { createWidget, type WidgetEnvironment } from 'expo-widgets'
import type { LandscapeWidgetProps } from './types'

/**
 * The landscape on Android: white reeds of different heights under a pale
 * sun, on the app's color. Android widgets can't tilt shapes, so misses show
 * as shorter reeds and in the words, rather than as a bend.
 *
 * Runs in the widget's own runtime: Expo UI components and modifiers only.
 */
function LandscapeWidgetLayout(props: LandscapeWidgetProps, environment: WidgetEnvironment) {
  'widget'
  const heights = [0.82, 1, 0.9, 1.08, 0.86, 1.04, 0.94]
  const count = Math.max(3, Math.min(7, props.reeds))
  const tall = (30 + 46 * props.growth) * (1 - props.bend * 0.25)
  const wide = (environment.widgetSize?.width ?? 0) > 220

  const reeds = []
  for (let i = 0; i < count; i++) {
    if (i > 0) reeds.push(<Spacer key={'s' + i} modifiers={[size(9, 1)]} />)
    reeds.push(
      <Box key={'r' + i} modifiers={[width(6), height(Math.round(tall * heights[i])), background('#ffffff'), cornerRadius(3)]}>
        <Spacer modifiers={[size(1, 1)]} />
      </Box>,
    )
  }

  return (
    <Column modifiers={[fillMaxSize(), background(props.tint), paddingAll(14), openURL('bendwell://')]}>
      <Row modifiers={[fillMaxWidth()]}>
        <Spacer modifiers={[size(wide ? 120 : 70, 1)]} />
        <Box modifiers={[size(30, 30), background(props.sun), cornerRadius(15)]}>
          <Spacer modifiers={[size(1, 1)]} />
        </Box>
      </Row>
      <Spacer modifiers={[size(1, 6)]} />
      <Row verticalAlignment='bottom' modifiers={[fillMaxWidth()]}>
        {reeds}
      </Row>
      <Box modifiers={[fillMaxWidth(), height(6), background(props.ground), cornerRadius(3)]}>
        <Spacer modifiers={[size(1, 1)]} />
      </Box>
      <Spacer modifiers={[size(1, 8)]} />
      <Text color='#ffffff' maxLines={1} style={{ fontSize: 15, fontWeight: 'bold' }}>
        {props.headline}
      </Text>
      {wide ? (
        <Text color='#ffffff' maxLines={2} style={{ fontSize: 12 }}>
          {props.detail}
        </Text>
      ) : null}
    </Column>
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
