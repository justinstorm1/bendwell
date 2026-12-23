import { HabitIcon } from '@/components/habit-icon'
import { useColors } from '@/hooks/use-colors'
import { formatDay } from '@/lib/dates'
import { describeGoal } from '@/lib/habits'
import { bringBackHabit, useHabits } from '@/lib/store'
import { toolbarIcons } from '@/lib/toolbar-icons'
import * as Haptics from 'expo-haptics'
import { router, Stack } from 'expo-router'
import { SymbolView } from 'expo-symbols'
import { Alert, Pressable, ScrollView, Text, View } from 'react-native'

/** Habits that became automatic. Each can come back to Today. */
export default function MasteredScreen() {
  const colors = useColors()
  const mastered = useHabits().filter((habit) => habit.graduatedAt)

  const bringBack = (id: string, name: string) =>
    Alert.alert(`Bring back “${name}”?`, 'It goes back on Today, with its reminders and streak.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Bring Back',
        onPress: () => {
          bringBackHabit(id)
          Haptics.selectionAsync()
        },
      },
    ])

  return (
    <>
      <Stack.Screen options={{ headerTitle: 'Mastered', headerTitleStyle: { color: colors.foreground } }} />
      <Stack.Toolbar placement='right'>
        <Stack.Toolbar.Button icon={toolbarIcons.close} accessibilityLabel='Close' onPress={() => router.back()} />
      </Stack.Toolbar>
      <ScrollView className='bg-background' contentInsetAdjustmentBehavior='automatic' contentContainerClassName='gap-4 px-4 pt-4 pb-10'>
        <Text className='px-2 text-sm text-muted'>
          Habits you kept steady long enough that they run on their own now. Bring one back if it starts to slip.
        </Text>
        {mastered.length === 0 ? (
          <View className='items-center gap-2 rounded-2xl border border-border bg-surface px-6 py-10'>
            <SymbolView name={{ ios: 'graduationcap', android: 'school' }} size={32} tintColor={colors.muted} />
            <Text className='text-center text-sm text-muted'>Nothing here yet. Habits graduate after about two steady months.</Text>
          </View>
        ) : (
          <View className='rounded-2xl border border-border bg-surface px-4'>
            {mastered.map((habit, index) => (
              <View key={habit.id} className={`flex-row items-center gap-3 py-3 ${index > 0 ? 'border-t border-border' : ''}`}>
                <HabitIcon icon={habit.icon} size={20} color={colors.primary} />
                <View className='flex-1 gap-0.5'>
                  <Text className='text-[15px] font-medium text-foreground' numberOfLines={1}>
                    {habit.name}
                  </Text>
                  <Text className='text-xs text-muted'>
                    {describeGoal(habit)} · since {formatDay(habit.graduatedAt!, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </Text>
                </View>
                <Pressable
                  onPress={() => bringBack(habit.id, habit.name)}
                  accessibilityRole='button'
                  accessibilityLabel={`Bring back ${habit.name}`}
                  hitSlop={8}
                  className='rounded-full border border-border px-3 py-1.5 active:opacity-70'
                >
                  <Text className='text-sm font-semibold text-foreground'>Bring back</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </>
  )
}
