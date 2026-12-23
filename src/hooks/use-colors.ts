import { useCSSVariable } from "uniwind";

/** Theme colors for props that take a color value rather than a class name. */
export function useColors() {
  const [background, foreground, muted, primary, warning, destructive, border] = useCSSVariable([
    "--color-background",
    "--color-foreground",
    "--color-muted",
    "--color-primary",
    "--color-warning",
    "--color-destructive",
    "--color-border",
  ]) as string[];
  return { background, foreground, muted, primary, warning, destructive, border };
}
