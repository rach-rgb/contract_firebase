import { Capacitor } from "@capacitor/core";

/** Vite mode of the Android debug build (`npm run android:debug`). It turns on the debug tools. */
export const NATIVE_DEBUG_MODE = "android-debug";

/** True inside the Android app shell (Capacitor WebView), false in a browser. */
export const isNativeApp: boolean = Capacitor.isNativePlatform();
