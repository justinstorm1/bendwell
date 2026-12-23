import { Uniwind } from "uniwind";

/** Repaints everything that uses --color-primary, in light and dark mode. */
export function applyPrimaryColor(color: string) {
  Uniwind.updateCSSVariables("light", { "--color-primary": color });
  Uniwind.updateCSSVariables("dark", { "--color-primary": color });
}

/** Suggested primary colors, shared by Settings and the walkthrough. */
export const COLOR_PRESETS = [
  { value: "#ee6045", label: "Coral" },
  { value: "#0285f7", label: "Blue" },
  { value: "#5856d6", label: "Indigo" },
  { value: "#af52de", label: "Purple" },
  { value: "#ff2d55", label: "Pink" },
  { value: "#ff3b30", label: "Red" },
  { value: "#34c759", label: "Green" },
  { value: "#30b0c7", label: "Teal" },
];
