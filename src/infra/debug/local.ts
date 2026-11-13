/** Debug features are active only when served from localhost. A convenience gate, not a security boundary. */
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Single source of truth: exact hostname match (no includes/endsWith, no LAN addresses). */
export const isLocalDebug: boolean =
  typeof location !== "undefined" && LOCAL_HOSTS.has(location.hostname);
