# BLACK VEIL — Android Build & Release Guide

This workspace contains the complete **Capacitor + Gradle** Android project under `/android` and PWA web assets under `/public`, configured for package ID **`com.blackveil.noir`**.

> **Environment Note:** The AI Studio Linux build container does not include JDK 21, Gradle build caches, the Android SDK, `keytool`, or `adb`. Therefore `.apk` and `.aab` binaries must be compiled on a workstation (or CI runner) with Android Studio / Android SDK installed.

## Prerequisites
- **Node.js** 22+ (24+ recommended if running `@capacitor/cli` v9 commands directly)
- **Android Studio** (or standalone Android SDK Command-Line Tools with API 35–37 & Build Tools)
- **JDK 21** (bundled with modern Android Studio)

## 1. Build & Copy Web Bundle into Android Assets
```bash
npm install
npm run build
rm -rf android/app/src/main/assets/public
mkdir -p android/app/src/main/assets/public
cp -r dist/* android/app/src/main/assets/public/
```
*(If using Node 24+, you can also run `npm run cap:sync`.)*

## 2. Build Debug APK (Install & Test on Phone)
```bash
cd android
./gradlew assembleDebug
```
Output location:
- `android/app/build/outputs/apk/debug/app-debug.apk`

Install over USB debugging:
```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

## 3. Generate a Release Keystore (Once — Keep Private!)
```bash
keytool -genkey -v -keystore blackveil-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 \
  -alias blackveil-release
```

Copy `android/keystore.properties.example` to `android/keystore.properties` and fill in your keystore path and passwords (never commit `keystore.properties` or `.jks` files). You can also supply these environment variables in CI:
- `BLACKVEIL_KEYSTORE_PATH`
- `BLACKVEIL_STORE_PASSWORD`
- `BLACKVEIL_KEY_ALIAS`
- `BLACKVEIL_KEY_PASSWORD`

## 4. Build Signed Release Android App Bundle (AAB) for Google Play
```bash
cd android
./gradlew bundleRelease
```
Output location:
- `android/app/build/outputs/bundle/release/app-release.aab`

## 5. Manual Android QA Checklist (Run on Physical Devices)
- [ ] Launch cold & warm — monochrome splash fades cleanly into live 3D Financial District with no black screen.
- [ ] Verify landscape lock (`sensorLandscape`) and notch/display cutout safe-area padding.
- [ ] Test simultaneous left-thumb movement + right-thumb camera drag (multi-touch).
- [ ] Test Sprint, Crouch/Stealth, Context Interact, Fire, Reload, Med-Stim, Pause, and Android hardware Back button.
- [ ] Walk through doors across all 12 districts and confirm dry/rain weather transitions and audio soundscapes.
- [ ] Save to `Case File 01–03`, force-close app, relaunch, and verify progress restores cleanly.
- [ ] Background app during active play / audio playback, resume, and verify audio resumes and no AI teleport occurs.
- [ ] Test `High`, `Medium`, and `Low` graphics quality presets and `30 FPS` vs `60 FPS` caps for thermals and stability.
- [ ] Capture 16:9 device screenshots for Google Play Console upload.
