import { Button } from '@/components/button'
import { confetti } from '@/components/confetti'
import { Donut } from '@/components/donut'
import { DemoInsights, DemoLock, DemoStreak, DemoToday, DemoUrge } from '@/components/onboarding/demos'
import { PHONE_HEIGHT, PHONE_WIDTH, PhoneFrame } from '@/components/onboarding/phone-frame'
import { Switch } from '@/components/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/tabs'
import { TextReveal } from '@/components/text-animation'
import { useColors } from '@/hooks/use-colors'
import { APP_NAME, APP_TAGLINE } from '@/lib/brand'
import { HabitIcon } from '@/components/habit-icon'
import { describeGoal } from '@/lib/habits'
import { ensureNotificationPermission } from '@/lib/reminders'
import { playSuccess } from '@/lib/sounds'
import { addHabits, newId, setOnboarded, setPrimaryColor, setSounds, setWeekStartsOn, useSettings } from '@/lib/store'
import { BUILD_TEMPLATES, type HabitTemplate, QUIT_TEMPLATES, TEMPLATES } from '@/lib/templates'
import { applyPrimaryColor, COLOR_PRESETS } from '@/lib/theme'
import * as Haptics from 'expo-haptics'
import { SymbolView } from 'expo-symbols'
import { type ReactNode, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import Animated, {
  Easing,
  Extrapolation,
  FadeInDown,
  interpolate,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  ZoomIn,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'

// The walkthrough pages show the phone; the last three set the app up.
const WALKTHROUGH = [
  {
    title: APP_NAME,
    body: `${APP_TAGLINE}. Build good habits, quit bad ones, and never lose everything over one off day.`,
    Demo: DemoLock,
  },
  {
    title: 'Log in one tap',
    body: 'Tap to log a step. Reach your goal and it plays a little chime. Go on, try it on the phone.',
    Demo: DemoToday,
  },
  {
    title: 'Quit, gently',
    body: 'Log slips honestly, without the guilt. When a craving hits, a 90-second breathing exercise helps it pass.',
    Demo: DemoUrge,
  },
  {
    title: 'Streaks that forgive',
    body: 'Missing once bends your streak instead of breaking it. Get back on track and it counts as a comeback.',
    Demo: DemoStreak,
  },
  {
    title: 'See what works',
    body: 'Learn which habits help each other and which days are hardest. Then share your year as art.',
    Demo: DemoInsights,
  },
]
const HABITS = WALKTHROUGH.length
const PREFERENCES = HABITS + 1
const DONE = HABITS + 2
const PAGES = DONE + 1
const CLAMP = Extrapolation.CLAMP
// Entrances ease out and stop: no overshoot.
const EASE_OUT = Easing.out(Easing.cubic)
const POP = ZoomIn.duration(200).easing(EASE_OUT)

type Paged = { index: number; x: SharedValue<number>; width: number }

/** Content that slides a little faster than its page and fades at the edges. */
function Parallax({ index, x, width, children, style }: Paged & { children: ReactNode; style?: object }) {
  const animated = useAnimatedStyle(() => {
    const distance = index - x.get() / width
    return {
      opacity: interpolate(Math.abs(distance), [0, 0.8], [1, 0], CLAMP),
      transform: [{ translateX: distance * width * 0.25 }],
    }
  })
  return <Animated.View style={[styles.column, style, animated]}>{children}</Animated.View>
}

/**
 * One mini screen inside the phone. Screens hand over in place: the old one
 * fades and settles back in the first half of a swipe, the new one comes
 * forward in the second half. Sliding them would leave a hard edge across
 * the phone where one screen's background ends.
 */
function DemoLayer({ index, x, width, active, children }: Paged & { active: boolean; children: ReactNode }) {
  const animated = useAnimatedStyle(() => {
    const distance = Math.abs(index - Math.min(x.get() / width, HABITS - 1))
    return {
      opacity: interpolate(distance, [0, 0.5], [1, 0], CLAMP),
      transform: [{ scale: interpolate(distance, [0, 0.5], [1, 0.94], CLAMP) }],
    }
  })
  return (
    <Animated.View style={[StyleSheet.absoluteFill, animated]} pointerEvents={active ? 'auto' : 'none'}>
      {children}
    </Animated.View>
  )
}

function Dot({ index, x, width }: Paged) {
  const colors = useColors()
  const animated = useAnimatedStyle(() => {
    const distance = Math.abs(x.get() / width - index)
    return {
      width: interpolate(distance, [0, 1], [22, 7], CLAMP),
      opacity: interpolate(distance, [0, 1], [1, 0.25], CLAMP),
    }
  })
  return <Animated.View style={[{ height: 7, borderRadius: 4, backgroundColor: colors.foreground }, animated]} />
}

/** A page title that rises in, word by word, the first time its page shows. */
function Title({ text, revealed, large }: { text: string; revealed: boolean; large?: boolean }) {
  const size = large ? 'text-[40px] leading-[46px]' : 'text-[30px] leading-[36px]'
  if (!revealed) return <View style={{ height: large ? 46 : 36 }} />
  return <TextReveal text={text} align='center' className={`${size} font-bold text-foreground`} stagger={70} />
}

function Body({ text, revealed }: { text: string; revealed: boolean }) {
  return (
    <Animated.Text
      key={revealed ? 'shown' : 'hidden'}
      entering={revealed ? FadeInDown.delay(260).duration(500) : undefined}
      className='text-center text-[16px] leading-[23px] text-muted'
      style={{ opacity: revealed ? 1 : 0 }}
    >
      {text}
    </Animated.Text>
  )
}

function Chip({ template, selected, onToggle }: { template: HabitTemplate; selected: boolean; onToggle: () => void }) {
  const colors = useColors()
  return (
    <Pressable
      onPress={onToggle}
      accessibilityRole='checkbox'
      accessibilityState={{ checked: selected }}
      accessibilityLabel={template.label}
      accessibilityHint={describeGoal(template.input)}
      className={`flex-row items-center gap-2 rounded-full px-4 py-2.5 active:opacity-70 ${selected ? 'bg-primary' : 'border border-border bg-surface'}`}
    >
      {selected ? (
        <Animated.View key='check' entering={POP}>
          <SymbolView name={{ ios: 'checkmark', android: 'check' }} size={15} weight='bold' tintColor='#ffffff' />
        </Animated.View>
      ) : (
        <HabitIcon icon={template.input.icon} size={15} color={colors.muted} />
      )}
      <Text className={`text-[15px] font-medium ${selected ? 'text-white' : 'text-foreground'}`}>{template.label}</Text>
    </Pressable>
  )
}

function ChipGroup({
  title,
  templates,
  selected,
  onToggle,
}: {
  title: string
  templates: HabitTemplate[]
  selected: string[]
  onToggle: (id: string) => void
}) {
  return (
    <View className='gap-3'>
      <Text className='ms-1 font-semibold text-muted'>{title}</Text>
      <View className='flex-row flex-wrap gap-2'>
        {templates.map((template) => (
          <Chip key={template.id} template={template} selected={selected.includes(template.id)} onToggle={() => onToggle(template.id)} />
        ))}
      </View>
    </View>
  )
}

function Card({ children }: { children: ReactNode }) {
  return <View className='gap-3 rounded-2xl border border-border bg-surface p-4'>{children}</View>
}

/**
 * First launch: a walkthrough of the app on a phone, with live demos, then
 * starter habits and preferences. Finishing it opens the app.
 */
export default function OnboardingScreen() {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const colors = useColors()
  const settings = useSettings()
  const reduceMotion = useReducedMotion()
  const scroll = useRef<Animated.ScrollView>(null)
  const x = useSharedValue(0)
  const [page, setPage] = useState(0)
  const [reached, setReached] = useState(0)
  const [selected, setSelected] = useState<string[]>([])
  const [evening, setEvening] = useState(false)

  const onScroll = useAnimatedScrollHandler((event) => {
    x.set(event.contentOffset.x)
  })

  const reveal = (index: number) => setReached((value) => Math.max(value, index))

  const arrive = (next: number) => {
    setPage(next)
    reveal(next)
    Haptics.selectionAsync()
    if (next === DONE) {
      playSuccess()
      confetti({ count: 120, origin: { x: width / 2, y: height * 0.32 } })
    }
  }

  // A page counts as shown once it's more than halfway in.
  useAnimatedReaction(
    () => Math.round(x.get() / width),
    (current, previous) => {
      if (previous !== null && current !== previous) scheduleOnRN(arrive, current)
    },
    [width],
  )

  // Its words start rising in as soon as it begins to slide into view.
  useAnimatedReaction(
    () => Math.min(PAGES - 1, Math.floor(x.get() / width + 0.85)),
    (incoming, previous) => {
      if (previous !== null && incoming !== previous) scheduleOnRN(reveal, incoming)
    },
    [width],
  )

  const goTo = (index: number) => scroll.current?.scrollTo({ x: index * width, animated: true })

  const toggle = (id: string) => {
    Haptics.selectionAsync()
    setSelected((value) => (value.includes(id) ? value.filter((item) => item !== id) : [...value, id]))
  }

  const pickColor = (color: string) => {
    Haptics.selectionAsync()
    applyPrimaryColor(color)
    setPrimaryColor(color)
  }

  const toggleEvening = async (on: boolean) => {
    if (!on) return setEvening(false)
    setEvening(true)
    if (!(await ensureNotificationPermission())) setEvening(false)
  }

  const finish = () => {
    const inputs = TEMPLATES.filter((template) => selected.includes(template.id)).map((template) => ({
      ...template.input,
      reminders: evening ? [{ id: newId(), hour: 20, minute: 0, days: [0, 1, 2, 3, 4, 5, 6] }] : [],
    }))
    if (inputs.length > 0) addHabits(inputs)
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
    // The root layout's guard swaps the walkthrough for the app.
    setOnboarded(true)
  }

  // Layout: a top bar, the phone, the page's words, then the bottom bar.
  const topBar = insets.top + 52
  const bottomBar = insets.bottom + 108
  const words = 176
  const phoneSpace = Math.max(240, height - topBar - bottomBar - words - 12)
  const scale = Math.min(phoneSpace / PHONE_HEIGHT, (width * 0.66) / PHONE_WIDTH)

  const stage = useAnimatedStyle(() => {
    const progress = x.get() / width
    const turn = progress - Math.floor(progress)
    // The phone settles back a touch mid-swipe and comes forward again on the
    // next page. No tilt: rocking it read as a bounce.
    const wobble = reduceMotion || progress >= HABITS - 1 ? 0 : Math.sin(turn * Math.PI)
    const leave = interpolate(progress, [HABITS - 1, HABITS - 0.4], [0, 1], CLAMP)
    return {
      opacity: 1 - leave,
      transform: [
        { translateY: wobble * 4 - leave * 80 },
        { scale: 1 - wobble * 0.025 - leave * 0.12 },
      ],
    }
  })

  const ringsBack = useAnimatedStyle(() => ({ transform: [{ translateX: (-x.get() / width) * 24 }] }))
  const ringsFront = useAnimatedStyle(() => ({ transform: [{ translateX: (-x.get() / width) * 56 }] }))

  const primaryLabel = page === 0 ? 'Get Started' : page === DONE ? 'Let’s Go' : page === HABITS && selected.length === 0 ? 'Skip for Now' : 'Continue'

  return (
    <View className='flex-1 bg-background'>
      {/* Two faint rings drift behind everything at different speeds. */}
      <Animated.View pointerEvents='none' style={[styles.bgRing, { width: width * 1.3, height: width * 1.3, top: -width * 0.45, left: -width * 0.55, borderColor: colors.primary }, ringsBack]} />
      <Animated.View pointerEvents='none' style={[styles.bgRing, { width: width * 0.9, height: width * 0.9, top: height * 0.5, left: width * 0.45, borderColor: colors.primary }, ringsFront]} />

      <Animated.ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps='handled'
      >
        {WALKTHROUGH.map((item, index) => (
          <View key={item.title} style={{ width, height, paddingTop: topBar + phoneSpace + 12, paddingBottom: bottomBar }}>
            <Parallax index={index} x={x} width={width} style={{ gap: 10, paddingHorizontal: 32 }}>
              <Title text={item.title} revealed={reached >= index} large={index === 0} />
              <Body text={item.body} revealed={reached >= index} />
            </Parallax>
          </View>
        ))}

        <View style={{ width, height, paddingTop: topBar, paddingBottom: bottomBar }}>
          <Parallax index={HABITS} x={x} width={width} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ gap: 24, paddingHorizontal: 20, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
              <View className='gap-2 px-3'>
                <Title text='Pick a few to start' revealed={reached >= HABITS} />
                <Body text='Tap any that fit. You can change them, or add your own, any time.' revealed={reached >= HABITS} />
              </View>
              <ChipGroup title='Build' templates={BUILD_TEMPLATES} selected={selected} onToggle={toggle} />
              <ChipGroup title='Quit or cut back' templates={QUIT_TEMPLATES} selected={selected} onToggle={toggle} />
            </ScrollView>
          </Parallax>
        </View>

        <View style={{ width, height, paddingTop: topBar, paddingBottom: bottomBar }}>
          <Parallax index={PREFERENCES} x={x} width={width} style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={{ gap: 16, paddingHorizontal: 20, paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
              <View className='gap-2 px-3 pb-2'>
                <Title text='Make it yours' revealed={reached >= PREFERENCES} />
                <Body text='All of this lives in Settings too.' revealed={reached >= PREFERENCES} />
              </View>
              <Card>
                <Text className='text-[15px] font-medium text-foreground'>Color</Text>
                <View className='flex-row flex-wrap justify-between gap-y-3' accessibilityRole='radiogroup'>
                  {COLOR_PRESETS.map((preset) => {
                    const chosen = settings.primaryColor.toLowerCase() === preset.value
                    return (
                      <Pressable
                        key={preset.value}
                        onPress={() => pickColor(preset.value)}
                        accessibilityRole='radio'
                        accessibilityState={{ checked: chosen }}
                        accessibilityLabel={preset.label}
                        hitSlop={4}
                        style={[styles.swatchRing, { borderColor: chosen ? preset.value : 'transparent' }]}
                      >
                        <View style={[styles.swatch, { backgroundColor: preset.value }]} />
                      </Pressable>
                    )
                  })}
                </View>
              </Card>
              <Card>
                <Text className='text-[15px] font-medium text-foreground'>Week starts on</Text>
                <Tabs variant='pill' value={String(settings.weekStartsOn)} onValueChange={(value) => setWeekStartsOn(value === '1' ? 1 : 0)}>
                  <TabsList>
                    <TabsTrigger value='0'>Sunday</TabsTrigger>
                    <TabsTrigger value='1'>Monday</TabsTrigger>
                  </TabsList>
                </Tabs>
              </Card>
              <Card>
                <View className='flex-row items-center justify-between gap-4'>
                  <View className='flex-1'>
                    <Text className='text-[15px] font-medium text-foreground'>Sounds</Text>
                    <Text className='text-xs text-muted'>A chime when you reach a goal</Text>
                  </View>
                  <Switch
                    checked={settings.sounds}
                    onCheckedChange={(on) => {
                      setSounds(on)
                      if (on) playSuccess({ force: true })
                    }}
                    accessibilityLabel='Sounds'
                  />
                </View>
                <View className='h-px bg-border' />
                <View className='flex-row items-center justify-between gap-4'>
                  <View className='flex-1'>
                    <Text className='text-[15px] font-medium text-foreground'>Evening check-in</Text>
                    <Text className='text-xs text-muted'>
                      {selected.length > 0 ? 'A reminder at 8 PM for the habits you picked' : 'Pick a habit first to get reminders'}
                    </Text>
                  </View>
                  <Switch
                    checked={evening && selected.length > 0}
                    onCheckedChange={toggleEvening}
                    disabled={selected.length === 0}
                    accessibilityLabel='Evening check-in'
                  />
                </View>
              </Card>
            </ScrollView>
          </Parallax>
        </View>

        <View style={{ width, height, paddingTop: topBar, paddingBottom: bottomBar }} className='justify-center'>
          <Parallax index={DONE} x={x} width={width} style={{ alignItems: 'center', gap: 28, paddingHorizontal: 32 }}>
            <View style={{ width: 210, height: 210 }} className='items-center justify-center'>
              {reached >= DONE ? (
                <>
                  <View style={StyleSheet.absoluteFill} className='items-center justify-center'>
                    <Donut segments={[{ value: 100, color: colors.primary }]} total={100} size={210} thickness={18} gap={0} accessible={false} />
                  </View>
                  <View style={StyleSheet.absoluteFill} className='items-center justify-center'>
                    <Donut segments={[{ value: 78, color: colors.warning }]} total={100} size={160} thickness={18} gap={0} accessible={false} />
                  </View>
                  <View style={StyleSheet.absoluteFill} className='items-center justify-center'>
                    <Donut segments={[{ value: 56, color: colors.primary }]} total={100} size={110} thickness={18} gap={0} accessible={false} />
                  </View>
                  <Animated.View entering={ZoomIn.delay(700).duration(360).easing(EASE_OUT)}>
                    <SymbolView name={{ ios: 'checkmark', android: 'check' }} size={34} weight='bold' tintColor={colors.foreground} />
                  </Animated.View>
                </>
              ) : null}
            </View>
            <View className='gap-2'>
              <Title text='You’re all set' revealed={reached >= DONE} />
              <Body
                text={
                  selected.length > 0
                    ? `${selected.length} ${selected.length === 1 ? 'habit is' : 'habits are'} ready. Small steps, every day, and kindness on the off days.`
                    : 'Add your first habit from the Today screen whenever you’re ready.'
                }
                revealed={reached >= DONE}
              />
            </View>
          </Parallax>
        </View>
      </Animated.ScrollView>

      {/* The phone sits above the pages; only the tappable demo takes touches. */}
      <Animated.View
        pointerEvents={page === 1 ? 'box-none' : 'none'}
        style={[{ position: 'absolute', top: topBar, left: 0, right: 0, height: phoneSpace, alignItems: 'center', justifyContent: 'center' }, stage]}
      >
        <PhoneFrame scale={scale} lightStatusBar={page === 0} pointerEvents='box-none'>
          {WALKTHROUGH.map(({ title, Demo }, index) => (
            <DemoLayer key={title} index={index} x={x} width={width} active={page === index}>
              <Demo active={page === index} />
            </DemoLayer>
          ))}
        </PhoneFrame>
      </Animated.View>

      <View style={{ position: 'absolute', top: insets.top + 6, right: 16, height: 40, justifyContent: 'center' }}>
        {page < HABITS ? (
          <Pressable onPress={() => goTo(HABITS)} accessibilityRole='button' hitSlop={10} className='px-2 py-1 active:opacity-60'>
            <Text className='text-[15px] font-semibold text-muted'>Skip</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: insets.bottom + 16, paddingHorizontal: 24, gap: 20 }}>
        <View className='flex-row items-center justify-center gap-1.5' accessible accessibilityLabel={`Page ${page + 1} of ${PAGES}`}>
          {Array.from({ length: PAGES }, (_, index) => (
            <Dot key={index} index={index} x={x} width={width} />
          ))}
        </View>
        <Button size='lg' className='w-full max-w-[480px] self-center' onPress={() => (page === DONE ? finish() : goTo(page + 1))}>
          {primaryLabel}
        </Button>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bgRing: { position: 'absolute', borderRadius: 9999, borderWidth: 36, opacity: 0.06 },
  // On an iPad the words would otherwise run the full width of the screen.
  column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  swatchRing: { width: 44, height: 44, borderRadius: 22, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 32, height: 32, borderRadius: 16 },
})
