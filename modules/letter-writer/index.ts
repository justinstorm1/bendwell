import { requireOptionalNativeModule } from "expo";

type LetterWriterModule = {
  /** Whether Apple's on-device model can be used now: iOS 26+, Apple Intelligence on, this language supported. */
  isAvailable(): boolean;
  /** Writes the weekly letter from a list of facts about the week. */
  write(facts: string): Promise<string>;
};

/** Null on Android, on builds made before this module, and on the web. */
export const LetterWriter = requireOptionalNativeModule<LetterWriterModule>("LetterWriter");
