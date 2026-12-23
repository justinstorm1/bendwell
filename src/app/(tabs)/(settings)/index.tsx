import { Button } from '@/components/button'
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerContent,
  ColorPickerHexInput,
  ColorPickerHue,
  ColorPickerPreset,
  ColorPickerPresets,
  ColorPickerTrigger,
} from '@/components/color-picker'
import { Switch } from '@/components/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/tabs'
import { useColors } from '@/hooks/use-colors'
import {
  DEFAULT_PRIMARY_COLOR,
  deleteAllHabits,
  setEnergyCheck,
  setLiveActivity,
  setSleepHint,
  setOnboarded,
  setPrimaryColor,
  setSounds,
  setWeekStartsOn,
  useHabits,
  useSettings,
} from '@/lib/store'
import { playSuccess } from '@/lib/sounds'
import { HEALTH_SOURCE, healthAvailable, requestHealthAccess } from '@/lib/health'
import { liveActivitiesAvailable } from '@/lib/widgets'
import { applyPrimaryColor, COLOR_PRESETS } from '@/lib/theme'
import { router, Stack } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'

const PRESETS = COLOR_PRESETS

function Section({ title, footer, children }: { title: string; footer?: string; children: React.ReactNode }) {
  return (
    <View className='gap-2'>
      <Text className='font-semibold ms-2 text-muted'>{title}</Text>
      <View className='gap-4 rounded-2xl border border-border bg-surface p-4'>{children}</View>
      {footer ? <Text className='mx-2 text-xs text-muted'>{footer}</Text> : null}
    </View>
  )
}

function LinkRow({ icon, title, detail, onPress }: { icon: { ios: string; android: string }; title: string; detail: string; onPress: () => void }) {
  const colors = useColors()
  return (
    <Pressable onPress={onPress} accessibilityRole='button' className='flex-row items-center gap-3 active:opacity-70'>
      <SymbolView name={{ ios: icon.ios as never, android: icon.android as never }} size={18} tintColor={colors.primary} />
      <View className='flex-1'>
        <Text className='text-[15px] font-medium text-foreground'>{title}</Text>
        <Text className='text-xs text-muted'>{detail}</Text>
      </View>
      <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} size={13} tintColor={colors.muted} />
    </Pressable>
  )
}

export default function SettingsScreen() {
  const colors = useColors()
  const settings = useSettings()
  const habits = useHabits()
  // The picker previews while dragging; the color is saved once it settles.
  const [color, setColor] = useState(settings.primaryColor)

  const preview = (value: string) => {
    const hex = value.slice(0, 7)
    setColor(hex)
    applyPrimaryColor(hex)
  }

  const save = (value: string) => {
    const hex = value.slice(0, 7)
    applyPrimaryColor(hex)
    setPrimaryColor(hex)
  }

  const reset = () => {
    setColor(DEFAULT_PRIMARY_COLOR)
    save(DEFAULT_PRIMARY_COLOR)
  }

  const confirmDeleteAll = () => {
    Alert.alert('Delete all habits?', 'Every habit, its history and its streak will be deleted. This can’t be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete All', style: 'destructive', onPress: deleteAllHabits },
    ])
  }

  return (
    <>
      <Stack.Screen
        options={{
          headerTitle: 'Settings',
          headerLargeTitleEnabled: true,
          headerTitleStyle: { color: colors.foreground },
        }}
      />
      <ScrollView
        className='bg-background'
        contentInsetAdjustmentBehavior='automatic'
        keyboardShouldPersistTaps='handled'
        contentContainerClassName='px-4 pt-6 pb-8 gap-6 w-full max-w-[640px] self-center'
      >
        <Section title='Week' footer='Sets where each week begins in the Today strip and on the Week tab.'>
          <Text className='text-[15px] font-medium text-foreground'>Week starts on</Text>
          <Tabs
            variant='pill'
            value={String(settings.weekStartsOn)}
            onValueChange={(value) => setWeekStartsOn(value === '1' ? 1 : 0)}
          >
            <TabsList>
              <TabsTrigger value='0'>Sunday</TabsTrigger>
              <TabsTrigger value='1'>Monday</TabsTrigger>
            </TabsList>
          </Tabs>
        </Section>

        <Section title='Appearance' footer='Used for checkmarks, progress rings, buttons and the tab bar.'>
          <ColorPicker value={color} onValueChange={preview} onValueCommit={save} alpha={false} className='gap-4'>
            <View className='flex-row items-center justify-between'>
              <Text className='text-[15px] font-medium text-foreground'>Primary color</Text>
              <ColorPickerTrigger accessibilityLabel={`Primary color, ${color.toUpperCase()}`} />
            </View>
            <ColorPickerPresets accessibilityLabel='Suggested colors' className='flex-row flex-wrap gap-3'>
              {PRESETS.map((preset) => (
                <ColorPickerPreset key={preset.value} value={preset.value} label={preset.label} />
              ))}
            </ColorPickerPresets>
            <ColorPickerContent accessibilityLabel='Primary color'>
              <ColorPickerArea />
              <ColorPickerHue />
              <ColorPickerHexInput />
            </ColorPickerContent>
          </ColorPicker>
          {color !== DEFAULT_PRIMARY_COLOR ? (
            <Button size='sm' variant='outline' onPress={reset}>
              Reset to Default
            </Button>
          ) : null}
        </Section>

        {liveActivitiesAvailable() ? (
          <Section
            title='Lock Screen'
            footer='Shows how many habits are done today, and what’s next, on the Lock Screen and in the Dynamic Island.'
          >
            <View className='flex-row items-center justify-between'>
              <Text className='text-[15px] font-medium text-foreground'>Today’s progress</Text>
              <Switch checked={settings.liveActivity} onCheckedChange={setLiveActivity} accessibilityLabel='Today’s progress on the Lock Screen' />
            </View>
          </Section>
        ) : null}

        <Section
          title='Energy'
          footer='Each morning, say how much energy you have. On a low day, habits with a small version count it in full.'
        >
          <View className='flex-row items-center justify-between'>
            <Text className='text-[15px] font-medium text-foreground'>Morning energy check</Text>
            <Switch checked={settings.energyCheck} onCheckedChange={setEnergyCheck} accessibilityLabel='Morning energy check' />
          </View>
          {settings.energyCheck && healthAvailable() ? (
            <>
              <View className='h-px bg-border' />
              <View className='flex-row items-center justify-between gap-4'>
                <View className='flex-1'>
                  <Text className='text-[15px] font-medium text-foreground'>Suggest from sleep</Text>
                  <Text className='text-xs text-muted'>After a night under 6 hours in {HEALTH_SOURCE}, suggests a low day</Text>
                </View>
                <Switch
                  checked={settings.sleepHint}
                  onCheckedChange={async (on) => {
                    if (!on) return setSleepHint(false)
                    if (await requestHealthAccess('sleep')) setSleepHint(true)
                  }}
                  accessibilityLabel='Suggest a low day from sleep'
                />
              </View>
            </>
          ) : null}
        </Section>

        <Section title='Habits'>
          <LinkRow
            icon={{ ios: 'wave.3.right', android: 'nfc' }}
            title='Cues and Tags'
            detail='Reminders after a routine, and NFC tags that log'
            onPress={() => router.push('/automations')}
          />
          <View className='h-px bg-border' />
          <LinkRow
            icon={{ ios: 'graduationcap.fill', android: 'school' }}
            title='Mastered'
            detail={`${habits.filter((habit) => habit.graduatedAt).length} graduated`}
            onPress={() => router.push('/mastered')}
          />
        </Section>

        <Section title='Sounds' footer='Plays when a habit reaches its goal for the day, week or month. Follows the silent switch.'>
          <View className='flex-row items-center justify-between'>
            <Text className='text-[15px] font-medium text-foreground'>Completion sound</Text>
            <Switch
              checked={settings.sounds}
              onCheckedChange={(on) => {
                setSounds(on)
                // A preview, so turning it on says what it does.
                if (on) playSuccess()
              }}
              accessibilityLabel='Completion sound'
            />
          </View>
        </Section>

        <Section title='Data' footer={`${habits.length} ${habits.length === 1 ? 'habit' : 'habits'} saved on this device.`}>
          <Pressable
            onPress={confirmDeleteAll}
            disabled={habits.length === 0}
            accessibilityRole='button'
            className={`active:opacity-70 ${habits.length === 0 ? 'opacity-40' : ''}`}
          >
            <Text className='text-[15px] font-semibold text-destructive'>Delete All Habits</Text>
          </Pressable>
        </Section>

        <Section title='Help'>
          <Pressable onPress={() => setOnboarded(false)} accessibilityRole='button' className='active:opacity-70'>
            <Text className='text-[15px] font-semibold text-primary'>Replay Walkthrough</Text>
          </Pressable>
        </Section>
      </ScrollView>
    </>
  )
}
