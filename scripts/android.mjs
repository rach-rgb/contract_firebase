#!/usr/bin/env node
/**
 * Android build and device helper. The app is the same Vite build as the web app, copied into
 * android/ by Capacitor, so every web change ships in the next APK.
 *
 *   node scripts/android.mjs doctor              check JDK, Android SDK, adb and connected devices
 *   node scripts/android.mjs debug [--install]   debug APK (debug tools, App Check debug provider)
 *   node scripts/android.mjs release [--install] release APK (Play Integrity, no debug tools)
 *   node scripts/android.mjs logcat              app, App Check and AICore logs of the device
 *
 * JDK / SDK lookup: JAVA_HOME and ANDROID_HOME, else the user-scope install that docs/android.md
 * describes (%LOCALAPPDATA%\Programs\jdk-21, %LOCALAPPDATA%\Android\Sdk).
 */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const APP_ID = "com.contractfirebase.ndaanalyzer";
const DEBUG_MODE = "android-debug";
const LOG_TAGS = [
  "OnDeviceModel",
  "NativeAppCheck",
  "FirebaseAppCheck",
  "DebugAppCheckProvider",
  "AICore",
  "Capacitor",
  "chromium",
];
const IS_WIN = process.platform === "win32";
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const ANDROID_DIR = join(ROOT, "android");

const BUILDS = {
  debug: { viteArgs: ["--mode", DEBUG_MODE], task: "assembleDebug", apkDir: "debug" },
  release: { viteArgs: [], task: "assembleRelease", apkDir: "release" },
};

function firstExisting(paths) {
  return paths.find((p) => p && existsSync(p));
}

function findJavaHome() {
  const local = process.env.LOCALAPPDATA;
  return firstExisting([process.env.JAVA_HOME, local && join(local, "Programs", "jdk-21")]);
}

function findSdk() {
  const local = process.env.LOCALAPPDATA;
  return firstExisting([
    process.env.ANDROID_HOME,
    process.env.ANDROID_SDK_ROOT,
    local && join(local, "Android", "Sdk"),
    join(homedir(), "Android", "Sdk"),
    join(homedir(), "Library", "Android", "sdk"),
  ]);
}

function toolEnv() {
  const env = { ...process.env };
  const javaHome = findJavaHome();
  const sdk = findSdk();
  const sep = IS_WIN ? ";" : ":";
  if (javaHome) {
    env.JAVA_HOME = javaHome;
    // Windows env keys are case-insensitive but a copied object is not: update the existing key.
    const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
    env[pathKey] = `${join(javaHome, "bin")}${sep}${env[pathKey] ?? ""}`;
  }
  if (sdk) env.ANDROID_HOME = sdk;
  return { env, javaHome, sdk };
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, { stdio: "inherit", shell: IS_WIN, ...opts });
  if (res.status !== 0) {
    console.error(`\n✗ ${cmd} ${args.join(" ")} failed (exit ${res.status ?? res.signal})`);
    process.exit(res.status ?? 1);
  }
  return res;
}

function capture(cmd, args, env) {
  const res = spawnSync(cmd, args, { encoding: "utf8", env, shell: false });
  // `java -version` writes to stderr.
  return res.status === 0 ? `${res.stdout}${res.stderr}`.trim() : null;
}

const adbPath = (sdk) => join(sdk, "platform-tools", IS_WIN ? "adb.exe" : "adb");

/** gradle reads the SDK path from android/local.properties; write it when it's missing. */
function ensureLocalProperties(sdk) {
  const file = join(ANDROID_DIR, "local.properties");
  if (!existsSync(file)) writeFileSync(file, `sdk.dir=${sdk.replaceAll("\\", "/")}\n`);
}

function connectedDevices(adb, env) {
  const out = capture(adb, ["devices", "-l"], env) ?? "";
  return out
    .split("\n")
    .slice(1)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("*"));
}

function doctor() {
  const { env, javaHome, sdk } = toolEnv();
  const ok = (label, value) =>
    console.log(`${value ? "✓" : "✗"} ${label}: ${value || "not found"}`);
  ok("Node", process.version);
  ok("JDK (JAVA_HOME)", javaHome);
  if (javaHome) {
    const java = join(javaHome, "bin", IS_WIN ? "java.exe" : "java");
    ok("java -version", capture(java, ["-version"], env)?.split("\n")[0]);
  }
  ok("Android SDK (ANDROID_HOME)", sdk);
  if (sdk) {
    ok(
      "platforms",
      existsSync(join(sdk, "platforms")) && readdirSync(join(sdk, "platforms")).join(", "),
    );
    ok(
      "build-tools",
      existsSync(join(sdk, "build-tools")) && readdirSync(join(sdk, "build-tools")).join(", "),
    );
    const adb = adbPath(sdk);
    ok("adb", existsSync(adb) && (capture(adb, ["version"], env) ?? "").split("\n")[0]);
    if (existsSync(adb)) {
      const devices = connectedDevices(adb, env);
      ok("devices", devices.length ? `\n    ${devices.join("\n    ")}` : "");
      if (!devices.length) {
        console.log(
          "  → Turn on USB debugging on the phone, connect it, and accept the prompt (docs/android.md).",
        );
      }
    }
  }
  ok(
    "google-services.json",
    existsSync(join(ANDROID_DIR, "app", "google-services.json")) &&
      "android/app/google-services.json",
  );
  if (!javaHome || !sdk) process.exitCode = 1;
}

function build(kind, install) {
  const spec = BUILDS[kind];
  const { env, javaHome, sdk } = toolEnv();
  if (!javaHome || !sdk) {
    console.error(
      "JDK or Android SDK not found. Run `npm run android:doctor` and see docs/android.md.",
    );
    process.exit(1);
  }
  ensureLocalProperties(sdk);
  run("npm", ["run", "ocr:assets"], { cwd: ROOT, env });
  run("npx", ["tsc", "-b"], { cwd: ROOT, env });
  run("npx", ["vite", "build", ...spec.viteArgs], { cwd: ROOT, env });
  run("npx", ["cap", "sync", "android"], { cwd: ROOT, env });
  // Absolute path: Windows may not search the working directory (NoDefaultCurrentDirectoryInExePath).
  const gradlew = join(ANDROID_DIR, IS_WIN ? "gradlew.bat" : "gradlew");
  run(gradlew, [spec.task, "--console=plain"], { cwd: ANDROID_DIR, env });

  const apkDir = join(ANDROID_DIR, "app", "build", "outputs", "apk", spec.apkDir);
  const apk = readdirSync(apkDir).find((f) => f.endsWith(".apk"));
  console.log(`\n✓ APK: ${join(apkDir, apk)}`);
  if (!install) return;

  const adb = adbPath(sdk);
  if (!connectedDevices(adb, env).length) {
    console.error("No device connected. Run `npm run android:doctor`.");
    process.exit(1);
  }
  if (apk.includes("unsigned")) {
    console.error(
      "The release APK is unsigned and can't be installed. Set the signing values (docs/android.md).",
    );
    process.exit(1);
  }
  run(adb, ["install", "-r", join(apkDir, apk)], { env, shell: false });
  run(adb, ["shell", "monkey", "-p", APP_ID, "-c", "android.intent.category.LAUNCHER", "1"], {
    env,
    shell: false,
  });
  console.log(
    "✓ Installed and launched. WebView: chrome://inspect/#devices · Logs: npm run android:logcat",
  );
}

function logcat() {
  const { env, sdk } = toolEnv();
  if (!sdk) process.exit(1);
  const filters = [...LOG_TAGS.map((t) => `${t}:V`), "*:S"];
  run(adbPath(sdk), ["logcat", "-v", "time", ...filters], { env, shell: false });
}

const [command, ...flags] = process.argv.slice(2);
const install = flags.includes("--install");
if (command === "doctor") doctor();
else if (command === "logcat") logcat();
else if (command in BUILDS) build(command, install);
else {
  console.error("Usage: node scripts/android.mjs <doctor|debug|release|logcat> [--install]");
  process.exit(1);
}
