/**
 * Control Center controls (iOS 18): log a habit without opening the app.
 * They read the habits the app shares in the app group and queue taps there
 * for the app to apply; see src/lib/controls.ts.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = () => ({
  type: "widget",
  name: "BendwellControls",
  displayName: "Bendwell",
  bundleIdentifier: ".controls",
  // Controls are iOS 18 and later. The app itself still runs from 16.4; there
  // this extension just isn't loaded.
  deploymentTarget: "18.0",
  entitlements: {
    "com.apple.security.application-groups": ["group.com.stormxr.bendwell"],
  },
});
