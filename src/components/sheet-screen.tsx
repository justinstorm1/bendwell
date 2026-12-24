import { BottomSheet, BottomSheetHeader, BottomSheetScrollView } from "@/components/bottom-sheet";
import { useColors } from "@/hooks/use-colors";
import { toolbarIcons } from "@/lib/toolbar-icons";
import { router, Stack } from "expo-router";
import { type ReactNode, useCallback, useRef, useState } from "react";
import { Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** The sheet's closing animation, with a little to spare. */
const SHEET_CLOSE_MS = 260;

/** A route's way out: on Android beUI's sheet slides away before the route closes. */
export function useSheetRoute() {
  const [open, setOpen] = useState(true);
  const closing = useRef(false);

  const close = useCallback(() => {
    // A second tap while it slides away would close the screen below too.
    if (closing.current) return;
    closing.current = true;
    const leave = () => {
      if (router.canGoBack()) router.back();
      else router.replace("/");
    };
    if (Platform.OS !== "android") return leave();
    setOpen(false);
    setTimeout(leave, SHEET_CLOSE_MS);
  }, []);

  return { open, close };
}

type SheetScreenProps = {
  title: string;
  /** From useSheetRoute. */
  sheet: ReturnType<typeof useSheetRoute>;
  /** The button that closes it: a cross, or a checkmark on iOS for screens that edit. Default: "close". */
  action?: "close" | "done";
  /** Classes for the scrolling content. */
  contentClassName?: string;
  /** Pinned below the content. */
  footer?: ReactNode;
  children: ReactNode;
};

/**
 * A scrolling screen presented over the one below: the native modal on iOS,
 * beUI's bottom sheet on Android. Its route needs `sheetOptions`.
 */
export function SheetScreen({ title, sheet, action = "close", contentClassName = "", footer, children }: SheetScreenProps) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const bottom = Math.max(insets.bottom, 16);

  if (Platform.OS === "android") {
    return (
      <BottomSheet
        open={sheet.open}
        onClose={sheet.close}
        snapPoints={["100%"]}
        topInset={insets.top + 12}
        bottomInset={bottom}
        accessibilityLabel={title}
        footer={footer}
      >
        <BottomSheetHeader title={title} />
        <BottomSheetScrollView>
          <View className={contentClassName}>{children}</View>
        </BottomSheetScrollView>
      </BottomSheet>
    );
  }

  return (
    <>
      <Stack.Screen options={{ headerTitle: title, headerTitleStyle: { color: colors.foreground } }} />
      <Stack.Toolbar placement="right">
        {action === "done" ? (
          <Stack.Toolbar.Button
            icon={toolbarIcons.save}
            accessibilityLabel="Done"
            variant="prominent"
            tintColor={colors.primary}
            onPress={sheet.close}
          />
        ) : (
          <Stack.Toolbar.Button icon={toolbarIcons.close} accessibilityLabel="Close" onPress={sheet.close} />
        )}
      </Stack.Toolbar>
      <View className="flex-1 bg-background">
        <ScrollView className="flex-1" contentInsetAdjustmentBehavior="automatic" contentContainerClassName={contentClassName}>
          {children}
        </ScrollView>
        {footer ? (
          <View className="border-t border-border px-4 pt-3" style={{ paddingBottom: bottom }}>
            {footer}
          </View>
        ) : null}
      </View>
    </>
  );
}
