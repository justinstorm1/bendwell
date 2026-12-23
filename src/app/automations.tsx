import { Button } from '@/components/button'
import { useColors } from '@/hooks/use-colors'
import { useHabits } from '@/lib/store'
import { toolbarIcons } from '@/lib/toolbar-icons'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import { type SFSymbol, SymbolView } from 'expo-symbols'
import { Linking, Platform, ScrollView, Share, Text, View } from 'react-native'

// Personal automations in the Shortcuts app that make good cues for a habit.
const CUES: { label: string; detail: string; icon: string }[] = [
  { label: 'Arrive', detail: 'Getting home, or to the gym', icon: 'location.fill' },
  { label: 'Apple Watch Workout', detail: 'When a workout ends', icon: 'figure.run' },
  { label: 'Focus', detail: 'When Work or Personal turns on or off', icon: 'moon.fill' },
  { label: 'Alarm', detail: 'When your wake-up alarm stops', icon: 'alarm.fill' },
  { label: 'Sleep', detail: 'When Wind Down starts', icon: 'bed.double.fill' },
]

function Steps({ steps }: { steps: string[] }) {
  return (
    <View className='gap-2.5'>
      {steps.map((step, index) => (
        <View key={index} className='flex-row gap-3'>
          <View className='size-6 items-center justify-center rounded-full bg-primary/15'>
            <Text className='text-xs font-bold text-primary'>{index + 1}</Text>
          </View>
          <Text className='flex-1 text-[15px] leading-[21px] text-foreground'>{step}</Text>
        </View>
      ))}
    </View>
  )
}

function Section({ title, icon, intro, children }: { title: string; icon: { ios: string; android: string }; intro: string; children: React.ReactNode }) {
  const colors = useColors()
  return (
    <View className='gap-4 rounded-2xl border border-border bg-surface p-4'>
      <View className='flex-row items-center gap-3'>
        <SymbolView name={{ ios: icon.ios as SFSymbol, android: icon.android as never }} size={22} tintColor={colors.primary} />
        <Text className='flex-1 text-[17px] font-semibold text-foreground'>{title}</Text>
      </View>
      <Text className='text-sm leading-[20px] text-muted'>{intro}</Text>
      {children}
    </View>
  )
}

/**
 * Reminders that follow real cues, and NFC tags that log a habit with a tap.
 * On iOS both are personal automations in the Shortcuts app, using the app's
 * Siri actions. On Android a tag holds a link that opens the app and logs.
 */
export default function AutomationsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>()
  const colors = useColors()
  const habit = useHabits().find((item) => item.id === id)
  const name = habit ? `“${habit.name}”` : 'your habit'
  const ios = Platform.OS === 'ios'
  const link = `bendwell://log/${habit?.id ?? '<habit>'}`

  return (
    <>
      <Stack.Screen options={{ headerTitle: 'Cues and Tags', headerTitleStyle: { color: colors.foreground } }} />
      <Stack.Toolbar placement='right'>
        <Stack.Toolbar.Button icon={toolbarIcons.close} accessibilityLabel='Close' onPress={() => router.back()} />
      </Stack.Toolbar>
      <ScrollView className='bg-background' contentInsetAdjustmentBehavior='automatic' contentContainerClassName='gap-5 px-4 pt-4 pb-10'>
        {ios ? (
          <Section
            title='Remind me after a cue'
            icon={{ ios: 'bell.badge.fill', android: 'notifications_active' }}
            intro={`Habits stick best right after something you already do. Instead of a fixed time, get a nudge for ${name} when the cue happens. It’s skipped if the habit is already done.`}
          >
            <Steps
              steps={[
                'Open the Shortcuts app, go to Automation, and tap +.',
                'Pick a cue, such as one of the ideas below.',
                'Choose Run Immediately.',
                `Add the action Remind Me of a Habit from Bendwell, and pick ${name}.`,
              ]}
            />
            <View className='gap-2'>
              {CUES.map((cue) => (
                <View key={cue.label} className='flex-row items-center gap-3 rounded-xl bg-background px-3 py-2.5'>
                  <SymbolView name={cue.icon as SFSymbol} size={17} tintColor={colors.muted} />
                  <View className='flex-1'>
                    <Text className='text-sm font-medium text-foreground'>{cue.label}</Text>
                    <Text className='text-xs text-muted'>{cue.detail}</Text>
                  </View>
                </View>
              ))}
            </View>
          </Section>
        ) : null}

        <Section
          title='Tap a tag to log'
          icon={{ ios: 'wave.3.right', android: 'nfc' }}
          intro={`Stick an NFC tag where the habit happens, like on a water bottle or a yoga mat. Hold your phone to it to log ${name}. Any NTAG sticker works.`}
        >
          {ios ? (
            <Steps
              steps={[
                'Open the Shortcuts app, go to Automation, and tap +.',
                'Choose NFC, tap Scan, and hold your iPhone to the tag. Give it a name.',
                'Choose Run Immediately.',
                `Add the action Log a Habit from Bendwell, and pick ${name}. Set an amount if one tap should count for more than one.`,
              ]}
            />
          ) : (
            <>
              <Steps
                steps={[
                  'Install an NFC writing app, such as NFC Tools.',
                  'Write a URL record with the link below to the tag.',
                  'Hold your phone to the tag: Bendwell opens and logs one.',
                ]}
              />
              <View className='rounded-xl bg-background px-3 py-2.5'>
                <Text selectable className='font-mono text-sm text-foreground'>
                  {link}
                </Text>
              </View>
            </>
          )}
        </Section>

        {ios ? (
          <Button className='self-center' onPress={() => Linking.openURL('shortcuts://')}>
            Open Shortcuts
          </Button>
        ) : habit ? (
          <Button className='self-center' onPress={() => Share.share({ message: link })}>
            Share Link
          </Button>
        ) : null}
      </ScrollView>
    </>
  )
}
