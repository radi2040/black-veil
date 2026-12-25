# BLACK VEIL Android Build Report

**Date:** 2026-12-25

**Status:** The GitHub Actions build succeeded on `fix/android-compile-sdk-37` and produced the debug APK and release AAB. The AAB is unsigned because release signing secrets are not configured. Local builds remain blocked because `dl.google.com` cannot be resolved in this environment.

## Project configuration

| Setting | Value |
| --- | --- |
| Game | BLACK VEIL |
| Engine / shell | Three.js game in React, packaged with Capacitor |
| Android application ID | `com.blackveil.noir` |
| Display name | `BLACK VEIL` |
| Orientation | Landscape (`sensorLandscape`) |
| Android minimum SDK | 26 |
| Android compile / target SDK | 36 / 36 |
| Android Gradle Plugin | 9.4.1 |
| Gradle wrapper | 9.8.2 |
| Java source / target | 21 |
| Android output for a successful debug build | `android/app/build/outputs/apk/debug/app-debug.apk` |

The Capacitor configuration is in `capacitor.config.ts`; Android build settings are in
`android/build.gradle`, `android/app/build.gradle`, `android/variables.gradle`, and
`android/app/src/main/AndroidManifest.xml`.

The cloud workflow is `.github/workflows/android-build.yml`. It syncs the Capacitor web
assets, installs Android API 36, builds a debug APK and release AAB, and uploads them as
the `BLACK-VEIL-android` Actions artifact. Without signing secrets, the AAB is unsigned;
the debug APK is installable for testing.

## Checks performed

- `npm run build` — passed. Vite built the PWA bundle; it reported a 1.18 MB minified
  JavaScript chunk (323.54 kB gzip).
- `npm run lint` — passed (`tsc --noEmit`).
- Dependency installation — plain `npm install` fails with `ERESOLVE`: the declared
  `esbuild@^0.25.0` conflicts with Vite 8.4.6's optional `esbuild@^0.27.0 || ^0.28.0`
  peer range. Dependencies were installed with `--legacy-peer-deps` for the checks above.
- `./gradlew assembleDebug` — blocked during Gradle project configuration. Gradle could
  not resolve `com.android.tools.build:gradle:9.4.1` or
  `com.google.gms:google-services:4.5.0` because `dl.google.com` could not be resolved.
- A cloud build confirmed that AndroidX Core 1.19.1 requires compile SDK 37, which is not
  yet available from the Android SDK package repository. The project pins AndroidX Core
  1.18.0 to remain compatible with the available API 36 platform.
- A subsequent cloud build passed with the API 36-compatible pin and uploaded the
  `BLACK-VEIL-android` artifact.
- Android SDK, `adb`, and emulator — not installed or discoverable in this environment.
  Therefore APK installation and device testing were not possible.
- Arabic subtitles — no Arabic text or Arabic subtitle language/rendering path was found
  in the application source. The cinematic intro supports English subtitles or subtitles
  off.
- Touch controls — an adaptive movement stick, camera drag area, sprint, interaction,
  crouch, fire, reload, and med-stim controls are already implemented in
  `src/components/TouchControls.tsx`.

## Unresolved items

1. Provide a network path to Google's Maven repository (`dl.google.com`) and an Android
   SDK containing API 36 and the required build tools, then rerun `cd android && ./gradlew
   assembleDebug`.
2. Install the resulting APK on an Android emulator or device and exercise the gameplay,
   controls, orientation, lifecycle, and save/load flows.
3. Resolve the `esbuild` / Vite peer-version mismatch so dependency installation works
   without `--legacy-peer-deps`.
4. The local worktree does **not** contain a generated `BLACK-VEIL.apk`. Download the
   artifact from the cloud Actions run after it completes successfully.
