import type { WidgetTimelineEntry } from 'expo-widgets'
import type { LandscapeWidgetProps } from './types'

// Platforms without widgets (web): the same shape as the iOS and Android widget.
export const LandscapeWidget = {
  updateSnapshot(_props: LandscapeWidgetProps) {},
  updateTimeline(_entries: WidgetTimelineEntry<LandscapeWidgetProps>[]) {},
  async getTimeline(): Promise<WidgetTimelineEntry<LandscapeWidgetProps>[]> {
    return []
  },
  reload() {},
}

export default LandscapeWidget
