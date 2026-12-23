import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";

// Keep the system splash up until the animated one below is on screen to take over.
SplashScreen.preventAutoHideAsync();

/** The splash background; the same coral as "backgroundColor" of expo-splash-screen in app.json. */
export const SPLASH_COLOR = "#F07055";
/** "imageWidth" of expo-splash-screen in app.json: the system splash draws splash-icon.png this wide. */
const SIZE = 240;

// The icon's artwork (assets/app.icon), in its 1024-point design space.
const WAVE = "M232 600 C 340 404 470 404 512 520 C 554 636 684 636 792 440";
const WAVE_LENGTH = 774;
const SUN = { cx: 512, cy: 372, r: 150, opacity: 0.45 };

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const DRAW = { duration: 720, easing: Easing.inOut(Easing.cubic) };
const RISE = { duration: 900, easing: Easing.out(Easing.cubic) };
const EXIT = { duration: 380, easing: Easing.out(Easing.quad) };
const EXIT_DELAY = 980;

/**
 * Picks up where the system splash leaves off. That one shows only the sun
 * (assets/images/splash-icon.png), so this starts from the same picture:
 * the wave draws itself across as the sun rises, then the logo grows and
 * fades away to show the app underneath.
 */
export function AnimatedSplash({ onDone }: { onDone: () => void }) {
  const reduceMotion = useReducedMotion();
  const [started, setStarted] = useState(false);
  const draw = useSharedValue(0);
  const rise = useSharedValue(0);
  const exit = useSharedValue(0);

  useEffect(() => {
    if (!started) return;
    if (reduceMotion) {
      draw.set(withTiming(1, { duration: 240 }));
      exit.set(withDelay(500, withTiming(1, EXIT, (finished) => finished && scheduleOnRN(onDone))));
      return;
    }
    draw.set(withDelay(80, withTiming(1, DRAW)));
    rise.set(withTiming(1, RISE));
    exit.set(withDelay(EXIT_DELAY, withTiming(1, EXIT, (finished) => finished && scheduleOnRN(onDone))));
  }, [started, reduceMotion, draw, rise, exit, onDone]);

  const waveProps = useAnimatedProps(() =>
    reduceMotion
      ? { strokeDashoffset: 0, strokeOpacity: draw.get() }
      : {
          strokeDashoffset: WAVE_LENGTH * (1 - draw.get()),
          // A zero-length dash still draws its round cap: hide the stroke until it moves.
          strokeOpacity: draw.get() > 0.001 ? 1 : 0,
        },
  );
  const sunProps = useAnimatedProps(() => ({ cy: SUN.cy - rise.get() * 16 }));
  const backdrop = useAnimatedStyle(() => ({ opacity: 1 - exit.get() }));
  const logo = useAnimatedStyle(() => ({ transform: [{ scale: 1 + exit.get() * 0.14 }] }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[StyleSheet.absoluteFill, styles.backdrop, backdrop]}
      // The first frame matches the system splash, so it can go without a fade.
      onLayout={() => {
        SplashScreen.hide();
        setStarted(true);
      }}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.center}>
        <Animated.View style={logo}>
          <Svg width={SIZE} height={SIZE} viewBox="0 0 1024 1024">
            <AnimatedCircle cx={SUN.cx} r={SUN.r} fill="#ffffff" fillOpacity={SUN.opacity} animatedProps={sunProps} cy={SUN.cy} />
            <AnimatedPath
              d={WAVE}
              fill="none"
              stroke="#ffffff"
              strokeWidth={124}
              strokeLinecap="round"
              strokeDasharray={[WAVE_LENGTH, WAVE_LENGTH]}
              animatedProps={waveProps}
            />
          </Svg>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: SPLASH_COLOR, zIndex: 1000 },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
});
