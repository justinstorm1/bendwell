import { Button } from '@/components/button'
import { SheetScreen, useSheetRoute } from '@/components/sheet-screen'
import { useColors } from '@/hooks/use-colors'
import { CLOUD_NAME, cloudSyncSupported, turnOnSync } from '@/lib/cloud-sync'
import { HEALTH_SOURCE, healthAvailable } from '@/lib/health'
import { type Plan, type PlanId, PLANS, type ProFeature, purchase, restore, usePro } from '@/lib/pro'
import * as Haptics from 'expo-haptics'
import { useLocalSearchParams } from 'expo-router'
import { type SFSymbol, SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Alert, Linking, Platform, Pressable, Text, View } from 'react-native'

type Benefit = { feature: ProFeature; title: string; detail: string; icon: { ios: SFSymbol; android: string } }

function benefits(): Benefit[] {
  const all: (Benefit | false)[] = [
    cloudSyncSupported() && {
      feature: 'sync',
      title: `Sync with ${CLOUD_NAME}`,
      detail: Platform.OS === 'ios' ? 'The same habits on your iPhone and iPad' : 'The same habits on all your Android devices',
      icon: { ios: 'arrow.triangle.2.circlepath.icloud.fill', android: 'cloud_sync' },
    },
    healthAvailable() && {
      feature: 'health',
      title: 'Habits that log themselves',
      detail: `Steps, sleep and more from ${HEALTH_SOURCE}`,
      icon: { ios: 'heart.fill', android: 'favorite' },
    },
    {
      feature: 'insights',
      title: 'Every pattern',
      detail: 'What helps you, and which days are hardest',
      icon: { ios: 'chart.line.uptrend.xyaxis', android: 'trending_up' },
    },
    {
      feature: 'letters',
      title: 'A letter every week',
      detail: 'A short, kind note about how your week went',
      icon: { ios: 'envelope.open.fill', android: 'drafts' },
    },
    {
      feature: 'colors',
      title: 'Any color',
      detail: 'Make the app and its widgets match you',
      icon: { ios: 'paintpalette.fill', android: 'palette' },
    },
  ]
  return all.filter((item) => item !== false)
}

const ORDER: PlanId[] = ['yearly', 'monthly', 'lifetime']
const SAVING = Math.round((1 - PLANS.yearly.amount / (PLANS.monthly.amount * 12)) * 100)
const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/'
const MANAGE_URL = Platform.OS === 'ios' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions'

function planDetail(plan: Plan) {
  if (plan.id === 'lifetime') return 'Pay once, keep it for good'
  if (plan.trialDays) return `${plan.trialDays} days free. Works out to $${(plan.amount / 12).toFixed(2)} a month`
  return 'Cancel anytime'
}

function buyLabel(plan: Plan) {
  if (plan.id === 'lifetime') return `Buy for ${plan.price}`
  return plan.trialDays ? `Start ${plan.trialDays}-Day Free Trial` : `Subscribe for ${plan.price} ${plan.per}`
}

/** What happens to the person's money, in full, next to the button. */
function terms(plan: Plan) {
  if (plan.id === 'lifetime') return `One payment of ${plan.price}. No subscription.`
  const starts = plan.trialDays ? `Free for ${plan.trialDays} days, then ${plan.price} ${plan.per}.` : `${plan.price} ${plan.per}.`
  return `${starts} Renews automatically. Cancel at least a day before.`
}

function PlanRow({ plan, selected, onPress }: { plan: Plan; selected: boolean; onPress: () => void }) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole='radio'
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${plan.name}, ${plan.price} ${plan.per}. ${planDetail(plan)}${plan.id === 'yearly' ? `. Save ${SAVING}%` : ''}`}
      className={`flex-row items-center gap-3 rounded-2xl border-2 bg-surface px-4 py-2.5 active:opacity-80 ${selected ? 'border-primary' : 'border-border'}`}
    >
      <SymbolView
        name={selected ? { ios: 'checkmark.circle.fill', android: 'check_circle' } : { ios: 'circle', android: 'circle' }}
        size={22}
        tintColor={selected ? colors.primary : colors.muted}
      />
      <View className='flex-1 gap-0.5'>
        <View className='flex-row flex-wrap items-center gap-x-2'>
          <Text className='text-[16px] font-semibold text-foreground'>{plan.name}</Text>
          {plan.id === 'yearly' ? <Text className='text-sm font-semibold text-primary'>Save {SAVING}%</Text> : null}
        </View>
        <Text className='text-xs text-muted'>{planDetail(plan)}</Text>
      </View>
      <View className='items-end'>
        <Text className='text-[16px] font-semibold text-foreground'>{plan.price}</Text>
        <Text className='text-xs text-muted'>{plan.per}</Text>
      </View>
    </Pressable>
  )
}

function TextLink({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole='button' hitSlop={12} className='active:opacity-60'>
      <Text className='text-sm font-medium text-muted'>{label}</Text>
    </Pressable>
  )
}

/** What Pro adds, and the three ways to get it. `feature` is what the person was reaching for. */
export default function ProScreen() {
  const { feature } = useLocalSearchParams<{ feature?: ProFeature }>()
  const colors = useColors()
  const sheet = useSheetRoute()
  const { isPro, plan: current } = usePro()
  const [chosen, setChosen] = useState<PlanId>('yearly')
  const [busy, setBusy] = useState<'buying' | 'restoring' | null>(null)
  const plan = PLANS[chosen]

  // What they came for leads the list.
  const list = benefits().sort((a, b) => Number(b.feature === feature) - Number(a.feature === feature))

  const unlocked = () => {
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    // They were turning sync on when the paywall came up.
    if (feature === 'sync') turnOnSync()
    sheet.close()
  }

  const buy = async () => {
    setBusy('buying')
    try {
      if (await purchase(chosen)) unlocked()
    } catch {
      Alert.alert('The purchase didn’t go through', 'You haven’t been charged. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  const bringBack = async () => {
    setBusy('restoring')
    try {
      if (await restore()) unlocked()
      else Alert.alert('Nothing to restore', 'There’s no Bendwell Pro purchase on this store account.')
    } catch {
      Alert.alert('Couldn’t restore purchases', 'Please try again.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <SheetScreen
      title='Bendwell Pro'
      sheet={sheet}
      contentClassName='gap-5 px-4 pt-2 pb-6 w-full max-w-[560px] self-center'
      footer={
        isPro ? null : (
          <View className='w-full max-w-[560px] gap-2 self-center'>
            <Button size='lg' onPress={buy} disabled={busy !== null} style={{ alignSelf: 'stretch' }}>
              {busy === 'buying' ? 'One moment…' : buyLabel(plan)}
            </Button>
            <Text className='text-center text-xs text-muted'>{terms(plan)}</Text>
            {__DEV__ ? <Text className='text-center text-xs text-warning'>Mock purchase: nothing is charged.</Text> : null}
          </View>
        )
      }
    >
      <View className='gap-1 px-2'>
        <Text className='text-2xl font-bold text-foreground'>{isPro ? 'You have Pro' : 'Go further, just as gently'}</Text>
        <Text className='text-[15px] leading-[21px] text-muted'>
          {isPro
            ? current
              ? `${PLANS[current].name} plan. Thank you for supporting Bendwell.`
              : 'Everything below is unlocked.'
            : 'Your habits, streaks and the craving timer stay free. Pro adds:'}
        </Text>
      </View>

      <View className='gap-3 px-2'>
        {list.map((item) => (
          <View key={item.feature} className='flex-row items-center gap-4'>
            <View className='w-7 items-center'>
              <SymbolView name={{ ios: item.icon.ios, android: item.icon.android as never }} size={24} tintColor={colors.primary} />
            </View>
            <View className='flex-1'>
              <Text className='text-[15px] font-semibold text-foreground'>{item.title}</Text>
              <Text className='text-sm text-muted'>{item.detail}</Text>
            </View>
          </View>
        ))}
      </View>

      {isPro ? (
        current && current !== 'lifetime' ? (
          <Button variant='outline' onPress={() => Linking.openURL(MANAGE_URL)}>
            Manage Subscription
          </Button>
        ) : null
      ) : (
        <>
          <View className='gap-2' accessibilityRole='radiogroup'>
            {ORDER.map((id) => (
              <PlanRow
                key={id}
                plan={PLANS[id]}
                selected={id === chosen}
                onPress={() => {
                  Haptics.selectionAsync()
                  setChosen(id)
                }}
              />
            ))}
          </View>
          <View className='flex-row flex-wrap justify-center gap-x-8 gap-y-3'>
            <TextLink label={busy === 'restoring' ? 'Restoring…' : 'Restore Purchases'} onPress={bringBack} disabled={busy !== null} />
            {Platform.OS === 'ios' ? <TextLink label='Terms of Use' onPress={() => Linking.openURL(TERMS_URL)} /> : null}
          </View>
        </>
      )}
    </SheetScreen>
  )
}
