export interface EnvCheck {
  ok: boolean;
  reason?: string;
}

/** Desktop Chrome 139+ with the built-in Prompt API (LanguageModel). */
export function checkEnvironment(): EnvCheck {
  const ua = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(ua)) {
    return {
      ok: false,
      reason: "Mobile devices are not supported. Please use desktop Chrome 139 or later.",
    };
  }
  const chrome = /Chrome\/(\d+)/.exec(ua);
  if (!chrome || /Edg\/|OPR\/|Brave/i.test(ua)) {
    return { ok: false, reason: "Only desktop Google Chrome 139 or later is supported." };
  }
  if (Number(chrome[1]) < 139) {
    return {
      ok: false,
      reason: `Chrome ${chrome[1]} is too old. Please update to Chrome 139 or later.`,
    };
  }
  if (!("LanguageModel" in self)) {
    return {
      ok: false,
      reason:
        "On-device AI (Prompt API) is unavailable in this browser. Check that your device meets Chrome's on-device model requirements.",
    };
  }
  return { ok: true };
}
