import { Button } from '@/components/button'
import { confetti } from '@/components/confetti'
import { Donut } from '@/components/donut'
import { useColors } from '@/hooks/use-colors'
import { useReducedMotionPreference } from '@/hooks/use-reduced-motion'
import { logHabit } from '@/lib/check-off'
import { todayKey } from '@/lib/dates'
import { HabitIcon } from '@/components/habit-icon'
import { playSuccess } from '@/lib/sounds'
import { logUrge, useHabits } from '@/lib/store'
import { startUrgeActivity } from '@/lib/widgets'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

/** Cravings rise and fade like a wave. Ninety seconds rides out the peak. */
const DURATION = 90
const INHALE = 4
const EXHALE = 6
const CYCLE = INHALE + EXHALE
const BREATH = Easing.inOut(Easing.sin)

function useSeconds(running: boolean) {
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    if (!running) return
    const started = Date.now()
    const timer = setInterval(() => {
      setElapsed(Math.min(DURATION, Math.floor((Date.now() - started) / 1000)))
    }, 250)
    return () => clearInterval(timer)
  }, [running])
  return elapsed
}

export default function UrgeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const habit = useHabits().find((item) => item.id === id)
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const reduceMotion = useReducedMotionPreference()
  const elapsed = useSeconds(true)
  const finished = elapsed >= DURATION
  const inhaling = elapsed % CYCLE < INHALE
  const remaining = DURATION - elapsed

  // The countdown follows to the Lock Screen and Dynamic Island if the app is left.
  const habitName = habit?.name
  useEffect(() => {
    if (!habitName) return
    return startUrgeActivity(habitName, DURATION)
  }, [habitName])

  // The circle grows on the in-breath and settles on the out-breath.
  const breath = useSharedValue(0)
  useEffect(() => {
    if (reduceMotion || finished) {
      cancelAnimation(breath)
      breath.set(withTiming(finished ? 1 : 0.5, { duration: 600 }))
      return
    }
    breath.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: INHALE * 1000, easing: BREATH }),
          withTiming(0, { duration: EXHALE * 1000, easing: BREATH }),
        ),
        -1,
      ),
    )
    return () => cancelAnimation(breath)
  }, [breath, reduceMotion, finished])

  // A soft tap at each turn of the breath, so it can be followed eyes closed.
  useEffect(() => {
    if (elapsed > 0 && !finished && elapsed % CYCLE === 0) Haptics.selectionAsync()
    if (elapsed > 0 && !finished && elapsed % CYCLE === INHALE) Haptics.selectionAsync()
  }, [elapsed, finished])

  useEffect(() => {
    if (finished) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
  }, [finished])

  const circle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.55 + breath.get() * 0.45 }],
    opacity: 0.35 + breath.get() * 0.4,
  }))
  const core = useAnimatedStyle(() => ({ transform: [{ scale: 0.8 + breath.get() * 0.2 }] }))

  if (!habit) {
    router.back()
    return null
  }

  const madeIt = () => {
    logUrge(habit.id, todayKey())
    playSuccess()
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    confetti({ count: 70 })
    router.back()
  }

  const slipped = () => {
    logHabit(habit, todayKey())
    router.back()
  }

  const minutes = Math.floor(remaining / 60)
  const seconds = String(remaining % 60).padStart(2, '0')
  const phase = finished ? 'You rode it out' : inhaling ? 'Breathe in' : 'Breathe out'

  return (
    <View className='flex-1 bg-background' style={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }}>
      <View className='flex-row items-center justify-between px-4'>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole='button'
          accessibilityLabel='Close'
          hitSlop={8}
          className='size-11 items-center justify-center rounded-full bg-surface active:opacity-70'
        >
          <SymbolView name={{ ios: 'xmark', android: 'close' }} size={16} weight='semibold' tintColor={colors.foreground} />
        </Pressable>
        <View className='flex-row items-center gap-1.5'>
          <HabitIcon icon={habit.icon} size={16} color={colors.muted} />
          <Text className='text-sm font-medium text-muted'>{habit.name}</Text>
        </View>
        <View className='size-11' />
      </View>

      <View className='flex-1 items-center justify-center gap-10 px-8'>
        <View className='gap-2'>
          <Text className='text-center text-2xl font-bold text-foreground'>This craving will pass</Text>
          <Text className='text-center text-[15px] leading-[21px] text-muted'>
            Urges rise and fall like a wave. Breathe with the circle and let this one roll by.
          </Text>
        </View>

        <View className='items-center justify-center' style={{ width: 280, height: 280 }}>
          <Animated.View
            style={[{ position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: colors.primary }, circle]}
          />
          <Animated.View
            style={[{ position: 'absolute', width: 150, height: 150, borderRadius: 75, backgroundColor: colors.primary, opacity: 0.9 }, core]}
          />
          <View style={{ position: 'absolute' }}>
            <Donut
              segments={[{ value: remaining, color: colors.foreground }]}
              total={DURATION}
              size={280}
              thickness={4}
              gap={0}
              accessibilityLabel={`${remaining} seconds left`}
            />
          </View>
          <Animated.Text
            key={phase}
            entering={FadeIn.duration(400)}
            exiting={FadeOut.duration(300)}
            className='text-lg font-semibold text-white'
            accessibilityLiveRegion='polite'
          >
            {phase}
          </Animated.Text>
        </View>

        <Text className='text-3xl font-bold text-foreground' style={{ fontVariant: ['tabular-nums'] }} accessibilityLabel={`${remaining} seconds left`}>
          {finished ? 'Done' : `${minutes}:${seconds}`}
        </Text>
      </View>

      <View className='gap-3 px-6'>
        <Button onPress={madeIt} variant={finished ? 'primary' : 'outline'} className='self-center'>
          I made it
        </Button>
        <Pressable onPress={slipped} accessibilityRole='button' className='items-center py-3 active:opacity-60'>
          <Text className='text-[15px] font-semibold text-muted'>I slipped</Text>
        </Pressable>
      </View>
    </View>
  )
}
