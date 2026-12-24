// The person's own Google Drive, for sync on Android. Google sign-in is only
// the key to it: Bendwell has no accounts, and asks for nothing but a hidden
// folder of its own. Loaded only on Android; the iOS app doesn't include it.

type SignInModule = typeof import("@react-native-google-signin/google-signin");

const SCOPE = "https://www.googleapis.com/auth/drive.appdata";

let loaded: SignInModule["GoogleSignin"] | null | undefined;

/** Null in builds made before the library was added. */
function load() {
  if (loaded !== undefined) return loaded;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    loaded = (require("@react-native-google-signin/google-signin") as SignInModule).GoogleSignin;
    // No client ID here: Google knows the app by its package name and signing key.
    loaded.configure({ scopes: [SCOPE] });
  } catch {
    loaded = null;
  }
  return loaded;
}

export type DriveConnection = "connected" | "cancelled" | "not-allowed" | "no-build";

/** Asks for a Google account and access to the app's folder. Throws when Google can't be reached or isn't set up. */
export async function connectDrive(): Promise<DriveConnection> {
  const google = load();
  if (!google) return "no-build";
  await google.hasPlayServices({ showPlayServicesUpdateDialog: true });
  const result = await google.signIn();
  if (result.type !== "success") return "cancelled";
  // The Drive box on Google's screen can be left unticked.
  if (result.data.scopes.includes(SCOPE)) return "connected";
  await google.signOut();
  return "not-allowed";
}

export async function disconnectDrive() {
  await load()?.signOut();
}

let lastToken: string | null = null;

/** A token for Drive, or null when nobody is signed in. Never shows a screen. */
export async function driveToken(): Promise<string | null> {
  const google = load();
  if (!google?.hasPreviousSignIn()) return null;
  if (!google.getCurrentUser() && (await google.signInSilently()).type !== "success") return null;
  lastToken = (await google.getTokens()).accessToken;
  return lastToken;
}

/** Drops a token Drive turned down, so the next one is new. Android keeps handing out old ones otherwise. */
export async function forgetDriveToken() {
  if (lastToken) await load()?.clearCachedAccessToken(lastToken);
  lastToken = null;
}
