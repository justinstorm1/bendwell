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
  getHabits,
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
import { CLOUD_NAME, cloudSyncSupported, syncNow, type SyncStatus, turnOffSync, turnOnSync, useSyncStatus } from '@/lib/cloud-sync'
import { type PlanId, PLANS, type ProOverride, setProOverride, simulateReinstall, usePro } from '@/lib/pro'
import { playSuccess } from '@/lib/sounds'
import { HEALTH_SOURCE, healthAvailable, requestHealthAccess } from '@/lib/health'
import { type Backup, BackupError } from '@/lib/backup'
import { exportData, importBackup, pickBackup } from '@/lib/transfer'
import { liveActivitiesAvailable } from '@/lib/widgets'
import { applyPrimaryColor, COLOR_PRESETS } from '@/lib/theme'
import { router, Stack } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native'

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

function syncDetail({ on, phase, lastSynced }: SyncStatus) {
  if (!on) return 'Off'
  if (phase === 'signed-out') {
    return Platform.OS === 'ios' ? 'Turn on iCloud Drive in the Settings app, under your name' : 'Signed out of Google. Reconnect to keep syncing.'
  }
  if (phase === 'no-build') return 'Needs a newer version of the app'
  if (phase === 'error') return 'Couldn’t finish syncing. It will try again.'
  if (phase === 'syncing' && !lastSynced) return 'Syncing…'
  if (!lastSynced) return 'Waiting to sync'
  return `Last synced ${new Date(lastSynced).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`
}

const openPro = (feature?: string) => router.push({ pathname: '/pro', params: feature ? { feature } : {} })

function proDetail(isPro: boolean, plan: PlanId | null) {
  if (!isPro) return 'Sync, habits that log themselves, and more'
  return plan ? `${PLANS[plan].name} plan` : 'Unlocked'
}

/** Development builds only: try every state without buying. */
function ProTestSection() {
  const { override } = usePro()
  return (
    <Section title='Pro testing' footer='Only in development builds. “Free” also hides what early users keep.'>
      <Tabs variant='pill' value={override} onValueChange={(value) => setProOverride(value as ProOverride)}>
        <TabsList>
          <TabsTrigger value='off'>Real</TabsTrigger>
          <TabsTrigger value='free'>Free</TabsTrigger>
          <TabsTrigger value='pro'>Pro</TabsTrigger>
        </TabsList>
      </Tabs>
      <Pressable onPress={simulateReinstall} accessibilityRole='button' className='active:opacity-70'>
        <Text className='text-[15px] font-semibold text-primary'>Simulate Reinstall</Text>
      </Pressable>
    </Section>
  )
}

function CloudSection() {
  const saved = useSyncStatus()
  const unlocked = usePro().has('sync')
  const status = { ...saved, on: saved.on && unlocked }
  const reconnect = Platform.OS === 'android' && status.phase === 'signed-out'
  return (
    <Section
      title={CLOUD_NAME}
      footer={`Keeps your habits the same on your ${Platform.OS === 'ios' ? 'iPhone and iPad, through your own iCloud' : 'Android devices, in a private folder in your own Google Drive'}. Numbers from ${HEALTH_SOURCE} and weekly letters stay on each device.`}
    >
      <View className='flex-row items-center justify-between gap-4'>
        <View className='flex-1'>
          <Text className='text-[15px] font-medium text-foreground'>Sync with {CLOUD_NAME}</Text>
          <Text className='text-xs text-muted'>{unlocked ? syncDetail(status) : saved.on ? 'Paused. Sync is part of Pro.' : 'Part of Pro'}</Text>
        </View>
        <Switch checked={status.on} onCheckedChange={(on) => (!unlocked ? openPro('sync') : on ? turnOnSync() : turnOffSync())}
          accessibilityLabel={`Sync with ${CLOUD_NAME}`} />
      </View>
      {status.on ? (
        <>
          <View className='h-px bg-border' />
          <Pressable onPress={() => (reconnect ? turnOnSync() : syncNow())} accessibilityRole='button' className='active:opacity-70'>
            <Text className='text-[15px] font-semibold text-primary'>{reconnect ? 'Reconnect Google Drive' : 'Sync Now'}</Text>
          </Pressable>
        </>
      ) : null}
    </Section>
  )
}

const countHabits = (count: number) => `${count} ${count === 1 ? 'habit' : 'habits'}`

export default function SettingsScreen() {
  const colors = useColors()
  const settings = useSettings()
  const habits = useHabits()
  // The picker previews while dragging; the color is saved once it settles.
  const [color, setColor] = useState(settings.primaryColor)
  // A color synced from another device shows here too.
  const [savedColor, setSavedColor] = useState(settings.primaryColor)
  if (savedColor !== settings.primaryColor) {
    setSavedColor(settings.primaryColor)
    setColor(settings.primaryColor)
  }
  const { isPro, plan, has } = usePro()
  const syncOn = useSyncStatus().on
  const syncing = syncOn && has('sync')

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

  const [moving, setMoving] = useState(false)

  const runExport = async () => {
    setMoving(true)
    try {
      await exportData()
    } catch {
      Alert.alert('Couldn’t export your data', 'Please try again.')
    } finally {
      setMoving(false)
    }
  }

  const finishImport = (backup: Backup, mode: 'add' | 'replace') => {
    importBackup(backup, mode)
    Alert.alert('Import finished', `You now have ${countHabits(getHabits().length)}.`)
  }

  const runImport = async () => {
    setMoving(true)
    try {
      const backup = await pickBackup()
      if (!backup) return
      if (habits.length === 0) return finishImport(backup, 'replace')
      Alert.alert(
        `Import ${countHabits(backup.habits.length)}?`,
        `Add keeps your habits and fills in what’s missing. Replace removes everything here first${syncing ? ', on all your synced devices' : ''}.`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Replace', style: 'destructive', onPress: () => finishImport(backup, 'replace') },
          { text: 'Add', onPress: () => finishImport(backup, 'add') },
        ],
      )
    } catch (error) {
      Alert.alert('Couldn’t import this file', error instanceof BackupError ? error.message : 'Please try again.')
    } finally {
      setMoving(false)
    }
  }

  const confirmDeleteAll = () => {
    Alert.alert('Delete all habits?', `Every habit, its history and its streak will be deleted${syncing ? ' on all your synced devices' : ''}. This can’t be undone.`, [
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
        <Section title='Bendwell Pro'>
          <LinkRow
            icon={{ ios: 'sparkles', android: 'auto_awesome' }}
            title={isPro ? 'You have Pro' : 'Get Pro'}
            detail={proDetail(isPro, plan)}
            onPress={() => openPro()}
          />
        </Section>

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
              {has('colors') ? (
                <ColorPickerTrigger accessibilityLabel={`Primary color, ${color.toUpperCase()}`} />
              ) : (
                <Pressable
                  onPress={() => openPro('colors')}
                  accessibilityRole='button'
                  accessibilityLabel='Custom color, part of Pro'
                  hitSlop={8}
                  className='flex-row items-center gap-1.5 active:opacity-70'
                >
                  <SymbolView name={{ ios: 'lock.fill', android: 'lock' }} size={12} tintColor={colors.muted} />
                  <Text className='text-sm font-medium text-muted'>Custom</Text>
                </Pressable>
              )}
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

        {cloudSyncSupported() ? <CloudSection /> : null}

        <Section title='Data' footer={`${countHabits(habits.length)} saved on this device. An export is a file with all of them, including numbers from ${HEALTH_SOURCE}.`}>
          <Pressable
            onPress={runExport}
            disabled={moving || habits.length === 0}
            accessibilityRole='button'
            className={`active:opacity-70 ${habits.length === 0 ? 'opacity-40' : ''}`}
          >
            <Text className='text-[15px] font-semibold text-primary'>Export Data</Text>
          </Pressable>
          <View className='h-px bg-border' />
          <Pressable onPress={runImport} disabled={moving} accessibilityRole='button' className='active:opacity-70'>
            <Text className='text-[15px] font-semibold text-primary'>Import Data</Text>
          </Pressable>
          <View className='h-px bg-border' />
          <Pressable
            onPress={confirmDeleteAll}
            disabled={habits.length === 0}
            accessibilityRole='button'
            className={`active:opacity-70 ${habits.length === 0 ? 'opacity-40' : ''}`}
          >
            <Text className='text-[15px] font-semibold text-destructive'>Delete All Habits</Text>
          </Pressable>
        </Section>

        {__DEV__ ? <ProTestSection /> : null}

        <Section title='Help'>
          <Pressable onPress={() => setOnboarded(false)} accessibilityRole='button' className='active:opacity-70'>
            <Text className='text-[15px] font-semibold text-primary'>Replay Walkthrough</Text>
          </Pressable>
        </Section>
      </ScrollView>
    </>
  )
}
