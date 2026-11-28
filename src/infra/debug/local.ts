import { isNativeApp, NATIVE_DEBUG_MODE } from "@/infra/platform";

/** Debug features are active only when served from localhost. A convenience gate, not a security boundary. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * Single source of truth: exact hostname match (no includes/endsWith, no LAN addresses).
 * The Android app is also served from `https://localhost`, so there only the debug build
 * (`npm run android:debug`) turns the tools on; the release build never does.
 */
export const isLocalDebug: boolean = isNativeApp
  ? import.meta.env.MODE === NATIVE_DEBUG_MODE
  : typeof location !== "undefined" && LOCAL_HOSTS.has(location.hostname);
