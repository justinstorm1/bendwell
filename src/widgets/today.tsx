import type { WidgetTimelineEntry } from 'expo-widgets'
import type { TodayWidgetProps } from './types'

// Platforms without widgets (web). The iOS and Android files define the real
// widget; this keeps the same shape so app code needs no platform checks.
export const TodayWidget = {
  updateSnapshot(_props: TodayWidgetProps) {},
  updateTimeline(_entries: WidgetTimelineEntry<TodayWidgetProps>[]) {},
  async getTimeline(): Promise<WidgetTimelineEntry<TodayWidgetProps>[]> {
    return []
  },
  reload() {},
}

export default TodayWidget
