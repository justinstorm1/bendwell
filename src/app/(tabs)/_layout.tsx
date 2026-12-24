import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';
import { useCSSVariable } from 'uniwind';

// Every icon is a black shape with see-through details, drawn as a template so
// the tab bar paints it: the primary color when selected, gray otherwise.
const icons = {
    today: {
        default: require('../../../assets/images/tabs/today.png'),
        selected: require('../../../assets/images/tabs/today-selected.png'),
    },
    week: {
        default: require('../../../assets/images/tabs/week.png'),
        selected: require('../../../assets/images/tabs/week-selected.png'),
    },
    settings: {
        default: require('../../../assets/images/tabs/settings.png'),
        selected: require('../../../assets/images/tabs/settings-selected.png'),
    },
};

export default function TabsLayout() {
    const [primaryColor, indicatorColor, rippleColor, surfaceColor] = useCSSVariable([
        "--color-primary",
        "--color-tab-indicator",
        "--color-tab-ripple",
        "--color-surface",
    ]) as string[];
    return (
        <NativeTabs
            minimizeBehavior='onScrollDown'
            tintColor={primaryColor}
            // iOS keeps its glass bar; Android's own default is a lavender that isn't in the theme.
            backgroundColor={Platform.OS === "android" ? surfaceColor : undefined}
            indicatorColor={indicatorColor}
            rippleColor={rippleColor}
        >
            <NativeTabs.Trigger name='(home)'>
                <NativeTabs.Trigger.Icon src={icons.today} renderingMode='template' />
                <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name='(week)'>
                <NativeTabs.Trigger.Icon src={icons.week} renderingMode='template' />
                <NativeTabs.Trigger.Label>Week</NativeTabs.Trigger.Label>
            </NativeTabs.Trigger>
            <NativeTabs.Trigger name='(settings)'>
                <NativeTabs.Trigger.Icon src={icons.settings} renderingMode='template' />
                <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
            </NativeTabs.Trigger>
        </NativeTabs>
    )
}
