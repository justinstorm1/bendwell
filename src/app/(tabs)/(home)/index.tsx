import { Button } from '@/components/button';
import { Donut } from '@/components/donut';
import { HabitRing } from '@/components/habit-ring';
import { NumberTicker } from '@/components/number';
import { EnergyCheck, GraduationOffer, MissPrompt } from '@/components/today-cards';
import { SwipeableList, type SwipeableListItem } from '@/components/swipeable-list';
import { WeekStrip } from '@/components/week-strip';
import { useColors } from '@/hooks/use-colors';
import { useToday } from '@/hooks/use-today';
import { addDays, type DateKey, formatDay, fromKey, toKey, type WeekStart } from '@/lib/dates';
import {
    activeOn,
    describeGoal,
    dueOn,
    describeProgress,
    describeStreak,
    type Habit,
    hasSmall,
    inProgress,
    isDoneOn,
    isLowDay,
    isSkipped,
    missedOn,
    onlySmallOn,
    progressOn,
    readyToGraduate,
    shortStreak,
    smallReached,
    streakInfo,
} from '@/lib/habits';
import { toggleSkip, toggleSmall } from '@/lib/check-off';
import { deleteHabit, useHabits, useSettings } from '@/lib/store';
import { toolbarIcons } from '@/lib/toolbar-icons';
import { router, Stack } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { Alert, type ColorValue, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';

type ActionIconProps = { size: number; color: ColorValue | undefined };

function PencilIcon({ size, color }: ActionIconProps) {
    return <SymbolView name={{ ios: 'pencil', android: 'edit' }} size={size} tintColor={color} />;
}

function SkipIcon({ size, color }: ActionIconProps) {
    return <SymbolView name={{ ios: 'forward.end.fill', android: 'skip_next' }} size={size} tintColor={color} />;
}

function UnskipIcon({ size, color }: ActionIconProps) {
    return <SymbolView name={{ ios: 'arrow.uturn.backward', android: 'undo' }} size={size} tintColor={color} />;
}

function SmallIcon({ size, color }: ActionIconProps) {
    return <SymbolView name={{ ios: 'leaf.fill', android: 'eco' }} size={size} tintColor={color} />;
}

function TrashIcon({ size, color }: ActionIconProps) {
    return <SymbolView name={{ ios: 'trash', android: 'delete' }} size={size} tintColor={color} />;
}

// From this window width, Building and Quitting sit side by side: an iPad, or an
// unfolded iPhone Duo. Read from the window so folding switches it at once.
const TWO_COLUMNS = 768;

function titleFor(day: DateKey, today: DateKey) {
    if (day === today) return 'Today';
    if (day === toKey(addDays(fromKey(today), -1))) return 'Yesterday';
    if (day > toKey(addDays(fromKey(today), -7))) return formatDay(day, { weekday: 'long' });
    return formatDay(day, { month: 'short', day: 'numeric' });
}

function confirmDelete(habit: Habit) {
    Alert.alert(`Delete “${habit.name}”?`, 'Its history and streak will be deleted too.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteHabit(habit.id) },
    ]);
}

type HabitSectionProps = {
    title: string;
    hint: string;
    habits: Habit[];
    day: DateKey;
    today: DateKey;
    weekStartsOn: WeekStart;
    /** Shares the row with the other section. */
    column?: boolean;
};

function HabitSection({ title, hint, habits, day, today, weekStartsOn, column }: HabitSectionProps) {
    const colors = useColors();
    if (habits.length === 0) return null;

    const items: SwipeableListItem[] = habits.map((habit) => {
        const quit = habit.kind === 'quit';
        const done = isDoneOn(habit, day, weekStartsOn);
        const skipped = isSkipped(habit, day);
        const { current: streak, state } = streakInfo(habit, today, weekStartsOn);
        const bent = state === 'bent';
        const progress = describeProgress(habit, day, weekStartsOn);
        const goal = describeGoal(habit);
        // Low-day and small-version progress says enough on its own.
        const special = hasSmall(habit) && (isLowDay(day) || onlySmallOn(habit, day));
        const summary = special || progress === goal || progress === habit.note ? progress : `${progress} · ${goal}`;
        // The small version, from a swipe right: offered until it's done, and undone for yes/no habits.
        const small = hasSmall(habit) && !skipped && day <= today ? smallReached(habit, day) : null;
        const smallAction =
            small === null || (small && habit.target > 1) || (!small && done)
                ? []
                : [{
                      id: 'small',
                      label: small ? 'Undo small' : 'Small',
                      icon: SmallIcon,
                      tone: 'success' as const,
                      onPress: () => toggleSmall(habit, day),
                  }];
        return {
            id: habit.id,
            title: habit.name,
            description: progress,
            meta: `${skipped ? 'Skipped' : done ? (quit ? 'On track' : 'Done') : quit ? 'Over the limit' : 'Not done'}, ${describeStreak(habit, streak)} streak${bent ? ', at risk' : ''}`,
            leftActions: smallAction,
            rightActions: [
                // A day off: neither keeps nor breaks the streak.
                {
                    id: 'skip',
                    label: skipped ? 'Unskip' : 'Skip',
                    icon: skipped ? UnskipIcon : SkipIcon,
                    tone: 'warning',
                    onPress: () => toggleSkip(habit, day),
                },
                {
                    id: 'edit',
                    label: 'Edit',
                    icon: PencilIcon,
                    tone: 'neutral',
                    onPress: () => router.push({ pathname: '/habit-form', params: { id: habit.id } }),
                },
                { id: 'delete', label: 'Delete', icon: TrashIcon, tone: 'danger', onPress: () => confirmDelete(habit) },
            ],
            content: (
                <View className='flex-row items-center gap-3.5'>
                    <HabitRing habit={habit} day={day} weekStartsOn={weekStartsOn} />
                    <View className='flex-1 gap-0.5'>
                        <Text className='text-[17px] font-medium leading-[22px] text-foreground' numberOfLines={1}>
                            {habit.name}
                        </Text>
                        <Text className='text-sm text-muted' numberOfLines={1}>
                            {habit.anchor && !special ? `${habit.anchor} · ${progress}` : summary}
                        </Text>
                    </View>
                    <View className='flex-row items-center gap-1'>
                        {/* A bent streak shows its icon in outline: one more miss breaks it. */}
                        <SymbolView
                            name={
                                quit
                                    ? { ios: bent ? 'shield' : 'shield.fill', android: 'shield' }
                                    : { ios: bent ? 'flame' : 'flame.fill', android: 'local_fire_department' }
                            }
                            tintColor={streak > 0 ? colors.warning : colors.muted}
                            size={16}
                            style={bent ? { opacity: 0.7 } : undefined}
                        />
                        <Text className='text-[15px] font-semibold text-foreground' style={{ fontVariant: ['tabular-nums'] }}>
                            {shortStreak(habit, streak)}
                        </Text>
                    </View>
                </View>
            ),
        };
    });

    return (
        <View className={column ? 'flex-1 gap-2' : 'gap-2'}>
            <Text className='font-semibold ms-2 text-muted'>{title}</Text>
            <SwipeableList
                items={items}
                onItemPress={(item) => router.push({ pathname: '/habit/[id]', params: { id: item.id, day } })}
            />
            <Text className='text-xs text-muted text-center mt-1'>{hint}</Text>
        </View>
    );
}

export default function TodayScreen() {
    const colors = useColors();
    const everyHabit = useHabits();
    // Graduated habits are on the Mastered shelf, not Today.
    const habits = inProgress(everyHabit);
    const mastered = everyHabit.length - habits.length;
    const { weekStartsOn, energyCheck } = useSettings();
    const today = useToday();
    const twoColumns = useWindowDimensions().width >= TWO_COLUMNS;
    const yesterday = toKey(addDays(fromKey(today), -1));
    // No pick means today, so the screen moves on by itself at midnight.
    const [picked, setPicked] = useState<DateKey | null>(null);
    const selected = picked ?? today;
    const select = (day: DateKey) => setPicked(day === today ? null : day);
    const isToday = selected === today;

    const dayHabits = habits.filter((habit) => activeOn(habit, selected));
    const building = dayHabits.filter((habit) => habit.kind === 'build');
    const quitting = dayHabits.filter((habit) => habit.kind === 'quit');
    // Skipped habits still show, but aren't counted for the day.
    const dueHabits = dayHabits.filter((habit) => dueOn(habit, selected));
    const doneCount = dueHabits.filter((habit) => isDoneOn(habit, selected, weekStartsOn)).length;
    // The ring fills with partial progress; the number counts finished habits.
    const progress = dueHabits.reduce((sum, habit) => sum + progressOn(habit, selected, weekStartsOn), 0);
    const leftCount = building.filter((habit) => dueOn(habit, selected) && !isDoneOn(habit, selected, weekStartsOn)).length;
    const overCount = quitting.filter((habit) => dueOn(habit, selected) && !isDoneOn(habit, selected, weekStartsOn)).length;
    const unexplained = habits.filter(
        (habit) => missedOn(habit, yesterday, today, weekStartsOn) && !habit.missReasons?.[yesterday],
    );
    // Each kind sorts on its own, so reordering needs two of a kind.
    const canReorder = (['build', 'quit'] as const).some((kind) => habits.filter((habit) => habit.kind === kind).length >= 2);
    const graduating = habits.find((habit) => readyToGraduate(habit, today, weekStartsOn));

    const status =
        dayHabits.length === 0
            ? 'No habits yet'
            : dueHabits.length === 0
              ? 'Day off'
              : leftCount > 0
              ? `${leftCount} left${isToday ? ' today' : ''}`
              : overCount > 0
                ? `${overCount} over the limit`
                : 'All done';

    return (
        <>
            <Stack.Screen
                options={{
                    headerTitle: titleFor(selected, today),
                    headerLargeTitleEnabled: true,
                    headerTitleStyle: { color: colors.foreground },
                }}
            />
            <Stack.Toolbar placement='left'>
                <Stack.Toolbar.Button
                    icon={toolbarIcons.today}
                    accessibilityLabel='Go to today'
                    hidden={isToday}
                    onPress={() => setPicked(null)}
                />
            </Stack.Toolbar>
            <Stack.Toolbar placement='right'>
                <Stack.Toolbar.Button
                    icon={toolbarIcons.reorder}
                    accessibilityLabel='Reorder habits'
                    hidden={!canReorder}
                    onPress={() => router.push('/reorder')}
                />
                <Stack.Toolbar.Button
                    icon={toolbarIcons.add}
                    accessibilityLabel='New habit'
                    onPress={() => router.push('/habit-form')}
                />
            </Stack.Toolbar>

            <ScrollView
                className='bg-background'
                contentInsetAdjustmentBehavior='automatic'
                contentContainerClassName={`px-4 pb-8 gap-6 w-full self-center ${twoColumns ? 'max-w-[960px]' : 'max-w-[640px]'}`}
            >
                <View className='flex-row justify-between items-center mt-6'>
                    <View className='flex-1'>
                        <Text className='font-semibold text-muted'>
                            {formatDay(selected, { weekday: 'long', month: 'long', day: 'numeric' })}
                        </Text>
                        <Text className='font-bold text-lg text-foreground'>{status}</Text>
                    </View>
                    <Donut segments={[{ value: progress }]} total={Math.max(1, dueHabits.length)} size={65} thickness={7}>
                        <NumberTicker
                            value={doneCount}
                            suffix={`/${dueHabits.length}`}
                            className='font-bold text-lg text-foreground'
                            style={{ alignSelf: 'center' }}
                        />
                    </Donut>
                </View>

                <WeekStrip habits={habits} selected={selected} onSelect={select} weekStartsOn={weekStartsOn} />

                {isToday && energyCheck && building.length > 0 ? <EnergyCheck day={today} habits={building} /> : null}

                {dayHabits.length > 0 ? (
                    <View className={twoColumns ? 'flex-row items-start gap-6' : 'gap-6'}>
                        <HabitSection
                            title='Building'
                            hint={
                                building.some(hasSmall)
                                    ? 'Tap a habit to log an amount. Swipe right for its small version, left to skip, edit or delete.'
                                    : 'Tap a habit to log an amount. Swipe left to skip, edit or delete.'
                            }
                            habits={building}
                            day={selected}
                            today={today}
                            weekStartsOn={weekStartsOn}
                            column={twoColumns}
                        />
                        <HabitSection
                            title='Quitting'
                            hint='Tap a habit to log a slip. Swipe left to skip, edit or delete.'
                            habits={quitting}
                            day={selected}
                            today={today}
                            weekStartsOn={weekStartsOn}
                            column={twoColumns}
                        />
                    </View>
                ) : mastered > 0 && habits.length === 0 ? null : (
                    <View className='items-center gap-3 rounded-2xl border border-border bg-surface px-6 py-10'>
                        <SymbolView name={{ ios: 'checklist', android: 'checklist' }} tintColor={colors.muted} size={36} />
                        <Text className='text-base font-semibold text-foreground'>
                            {habits.length === 0 ? 'Start your first habit' : 'No habits on this day'}
                        </Text>
                        <Text className='text-sm text-muted text-center'>
                            {habits.length === 0
                                ? 'Build something new, like going to the gym, or quit something, like smoking.'
                                : 'Habits you added later don’t count against earlier days.'}
                        </Text>
                        {habits.length === 0 ? (
                            <Button className='self-center' onPress={() => router.push('/habit-form')}>
                                Add a habit
                            </Button>
                        ) : null}
                    </View>
                )}

                {/* After the habits: the day's list comes first, these can wait. */}
                {isToday && unexplained.length > 0 ? <MissPrompt habits={unexplained} today={today} /> : null}
                {isToday && graduating ? <GraduationOffer habit={graduating} today={today} /> : null}

                {mastered > 0 ? (
                    <Pressable
                        onPress={() => router.push('/mastered')}
                        accessibilityRole='button'
                        className='flex-row items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 active:opacity-70'
                    >
                        <SymbolView name={{ ios: 'graduationcap.fill', android: 'school' }} size={20} tintColor={colors.primary} />
                        <Text className='flex-1 text-[15px] font-medium text-foreground'>Mastered</Text>
                        <Text className='text-[15px] text-muted'>{mastered}</Text>
                        <SymbolView name={{ ios: 'chevron.right', android: 'chevron_right' }} size={13} tintColor={colors.muted} />
                    </Pressable>
                ) : null}
            </ScrollView>
        </>
    );
}
