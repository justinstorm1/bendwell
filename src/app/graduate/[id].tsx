import { Button } from '@/components/button'
import { confetti } from '@/components/confetti'
import { HabitIcon } from '@/components/habit-icon'
import { NumberTicker } from '@/components/number'
import { TextReveal } from '@/components/text-animation'
import { useColors } from '@/hooks/use-colors'
import { useToday } from '@/hooks/use-today'
import { diffDays, streakInfo } from '@/lib/habits'
import { playSuccess } from '@/lib/sounds'
import { graduateHabit, useHabits, useSettings } from '@/lib/store'
import * as Haptics from 'expo-haptics'
import { router, useLocalSearchParams } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { useState } from 'react'
import { Text, useWindowDimensions, View } from 'react-native'
import Animated, { Easing, FadeIn, ZoomIn } from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

const EASE_OUT = Easing.out(Easing.cubic)

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View className='flex-1 items-center gap-0.5 rounded-2xl bg-surface px-3 py-3'>
      <NumberTicker value={value} className='text-2xl font-bold text-foreground' />
      <Text className='text-center text-xs font-medium text-muted'>{label}</Text>
    </View>
  )
}

/**
 * The graduation moment: a habit that has become automatic leaves Today for
 * the Mastered shelf. It keeps its history and can come back any time.
 */
export default function GraduateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const habit = useHabits().find((item) => item.id === id)
  const { weekStartsOn } = useSettings()
  const today = useToday()
  const colors = useColors()
  const insets = useSafeAreaInsets()
  const { width, height } = useWindowDimensions()
  const [graduated, setGraduated] = useState(false)

  if (!habit) {
    router.back()
    return null
  }

  const { best, comebacks } = streakInfo(habit, today, weekStartsOn)
  const days = diffDays(habit.since, today) + 1

  const graduate = () => {
    graduateHabit(habit.id, today)
    setGraduated(true)
    playSuccess()
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    confetti({ count: 140, origin: { x: width / 2, y: height * 0.3 } })
  }

  return (
    <View className='flex-1 bg-background px-6' style={{ paddingTop: insets.top + 48, paddingBottom: insets.bottom + 20 }}>
      <View className='flex-1 items-center justify-center gap-6'>
        <Animated.View
          key={graduated ? 'cap' : 'habit'}
          entering={ZoomIn.duration(320).easing(EASE_OUT)}
          className='size-28 items-center justify-center rounded-full bg-primary/15'
        >
          {graduated ? (
            <SymbolView name={{ ios: 'graduationcap.fill', android: 'school' }} size={52} tintColor={colors.primary} />
          ) : (
            <HabitIcon icon={habit.icon} size={48} color={colors.primary} />
          )}
        </Animated.View>
        <View className='items-center gap-2'>
          <TextReveal
            key={graduated ? 'done' : 'ask'}
            text={graduated ? `${habit.name} graduated` : `Graduate ${habit.name}?`}
            align='center'
            className='text-[30px] font-bold leading-[36px] text-foreground'
            stagger={60}
          />
          <Animated.Text key={graduated ? 'b' : 'a'} entering={FadeIn.delay(200).duration(400)} className='text-center text-[16px] leading-[23px] text-muted'>
            {graduated
              ? 'It’s part of your day now. Find it on the Mastered shelf, and bring it back any time.'
              : 'It moves off Today and its reminders stop. Its history stays, and you can bring it back any time.'}
          </Animated.Text>
        </View>
        <View className='w-full flex-row gap-3'>
          <Stat value={days} label={days === 1 ? 'Day' : 'Days'} />
          <Stat value={best} label='Best streak' />
          <Stat value={comebacks} label={comebacks === 1 ? 'Comeback' : 'Comebacks'} />
        </View>
      </View>
      {graduated ? (
        <Button onPress={() => router.back()}>Done</Button>
      ) : (
        <View className='gap-2'>
          <Button onPress={graduate}>Graduate</Button>
          <Button variant='ghost' onPress={() => router.back()}>
            Not now
          </Button>
        </View>
      )}
    </View>
  )
}
