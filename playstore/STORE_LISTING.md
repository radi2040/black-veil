# BLACK VEIL — Google Play Store Listing

## App Identity
- **App Title:** BLACK VEIL: Noir Detective
- **Package / Application ID:** `com.blackveil.noir`
- **Version:** `1.0.0` (versionCode `1`)
- **Orientation:** Landscape (`sensorLandscape`)
- **Category:** Games → Adventure
- **Price / Monetization:** Paid / Premium Offline (no ads, no tracking)
- **Content Rating Target:** Teen / PEGI 12–16 (stylized noir firearms, psychological thriller themes)

## Short Description (≤ 80 characters)
Monochrome 3D sci-fi noir detective thriller across 12 interconnected districts.

## Full Description
Paris, 2054. Dr. Elias Voss vanished five years ago—and every clue leads back to a classified 2026 program and the single year erased from your own memory.

**BLACK VEIL** is a pure black-and-white 3D detective investigation inspired by high-contrast French animated science-fiction noir. Explore twelve architecturally distinct brutalist districts connected by working transit doors, underground tunnels, dry marble ministries, rain-lashed industrial docks, and windswept rooftop catwalks.

### Key Features
- **Strict Monochrome 3D World:** Pure black, white, and silver-grey brutalist architecture with dramatic directional shadows, fog, wet reflections, and localized weather (dry indoors & underground, dynamic rain on designated streets and rooftops).
- **12 Interconnected Districts:** Financial District, Corporate Headquarters, Palais du Conseil, Police Precinct, Residential District, The Old City, Abandoned Archive Hall, Underground Metro, Industrial District, Underground Black Lab, Rooftop Network, and Sub-Zero Vault.
- **Deep Mystery Narrative:** 5 narrative acts, 5 conspiracy layers, 20 physical evidence clues, 12 interactive characters with trust tracking, contradiction deductions, side investigations, and 6 distinct endings.
- **Built for Android Smartphones:** Multi-touch twin-thumb controls (movement joystick, independent right-side camera drag, Sprint, Crouch/Stealth, context-aware Interact, Fire, Reload, and quick Med-Stim), adjustable touch opacity/sensitivity, safe-area cutout support, and fullscreen immersive mode.
- **Adaptive Performance:** Dedicated 30 FPS battery/thermal cap or 60 FPS mode, High/Medium/Low quality presets, automatic dynamic resolution scaling, and NPC animation throttling.
- **Original Adaptive Soundtrack:** Dark minimalist orchestral electronics, localized rain audio, footsteps, and spatialized sound effects with independent Music and SFX volume sliders.
- **Offline-First & Multi-Slot Saving:** Automatic checkpointing plus 3 manual save slots with FNV-1a checksum integrity verification and automatic backup recovery.

## Graphic Assets Included in `playstore/`
- `playstore/app-icon-512x512.png` — 512×512 PNG store icon (monochrome)
- `playstore/feature-graphic-1024x500.png` — 1024×500 PNG Play Store feature graphic
- `playstore/splash-1920x1080.png` — 1920×1080 PNG landscape splash artwork

*Capture 4–8 in-game 16:9 device screenshots (Financial District rain, Metro tunnel, Palais du Conseil, Black Lab, Rooftop Network, Dossier board) directly from an installed Android build before publishing.*

## Android Permissions Review
- `android.permission.INTERNET` — Optional/default Capacitor WebView permission (used only if loading Google Fonts on first online run; the game operates offline with cached assets and local storage).
- **Hardware Features:** OpenGL ES 3.0 (`required=true`), Touchscreen (`required=true`).
- **Dangerous Permissions Requested:** None (no camera, microphone, location, contacts, SMS, phone, or external storage).
