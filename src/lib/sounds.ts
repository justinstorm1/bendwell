import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { getSettings } from "./store";

// beUI's Success sound (beui.dev/sounds/success-sound): two soft mallet notes
// rising a fifth. beUI synthesizes its sounds live with Web Audio, which React
// Native doesn't have, so each was rendered once through beUI's own engine.
const SUCCESS = require("../../assets/sounds/success.wav");

let success: AudioPlayer | null = null;

/** Loads the sounds ahead of time, so the first play isn't late. */
export function prepareSounds() {
  // Release builds also render the routes once in Node to build the server
  // manifest; there's no window or audio there, so nothing is loaded.
  if (success || typeof window === "undefined") return;
  // UI sounds: quiet when the ringer is off, and never pause the user's music.
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: "mixWithOthers" }).catch(() => undefined);
  success = createAudioPlayer(SUCCESS);
}

function play(player: AudioPlayer | undefined | null, force = false) {
  if (!player || (!force && !getSettings().sounds)) return;
  // Rewind first, so the same sound twice in a row plays twice.
  player
    .seekTo(0)
    .then(() => player.play())
    .catch(() => undefined);
}

/** A goal reached, an urge beaten, a comeback. */
export function playSuccess(options?: { force?: boolean }) {
  prepareSounds();
  play(success, options?.force);
}
