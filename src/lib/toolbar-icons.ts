import { Stack } from "expo-router";
import type { ComponentProps } from "react";
import { Platform } from "react-native";

type ToolbarIcon = NonNullable<ComponentProps<typeof Stack.Toolbar.Button>["icon"]>;

// iOS toolbars take SF Symbols; Android toolbars need an image.
function pick(sfSymbol: ToolbarIcon, image: ToolbarIcon): ToolbarIcon {
  return Platform.OS === "ios" ? sfSymbol : image;
}

export const toolbarIcons = {
  add: pick("plus", require("../../assets/images/toolbar/plus.png")),
  close: pick("xmark", require("../../assets/images/toolbar/close.png")),
  save: pick("checkmark", require("../../assets/images/toolbar/check.png")),
  previous: pick("chevron.left", require("../../assets/images/toolbar/chevron-left.png")),
  next: pick("chevron.right", require("../../assets/images/toolbar/chevron-right.png")),
  today: pick("calendar.badge.clock", require("../../assets/images/toolbar/today.png")),
  edit: pick("pencil", require("../../assets/images/toolbar/edit.png")),
  reorder: pick("arrow.up.arrow.down", require("../../assets/images/toolbar/reorder.png")),
};
