/**
 * The Apple Watch app: today's build habits, logged from the wrist. It talks
 * to the phone over WatchConnectivity; the phone's side is modules/watch-link
 * and src/lib/watch.ts.
 *
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = () => ({
  type: "watch",
  name: "BendwellWatch",
  displayName: "Bendwell",
  bundleIdentifier: ".watchkitapp",
  deploymentTarget: "10.0",
  icon: "../../assets/images/icon.png",
});
