import type { CapacitorConfig } from "@capacitor/cli";

// The Android app is a shell around the same Vite build (`dist/`). WebView debugging follows the
// Android build type: on in debug builds, off in release builds.
const config: CapacitorConfig = {
  appId: "com.contractfirebase.ndaanalyzer",
  appName: "NDA Analyzer",
  webDir: "dist",
  // The bridge would log every plugin result to Logcat: App Check tokens and on-device model
  // output, which can quote the contract. Keep it off in every build.
  loggingBehavior: "none",
};

export default config;
