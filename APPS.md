# ApnaKart on Android, iPhone and Windows

ApnaKart is one app that runs everywhere. Deploy it once (see `DEPLOY.md`) and it works as an **installable app** on phones and laptops, with no store needed. Native store apps are optional.

## 1. For your users: install from the website (no store, works today)

Open your site (it must be `https://`) and install it:

| Device | How |
|---|---|
| **Android** (Chrome) | An **Install** bar appears at the bottom. Tap it. Or: menu (three dots) -> *Install app* / *Add to Home screen* |
| **iPhone / iPad** (Safari only) | Tap the **Share** button -> **Add to Home Screen** -> *Add*. (The bar shows these steps.) |
| **Windows / Mac / Linux laptop** (Chrome or Edge) | Click the **install icon** at the right end of the address bar, or menu -> *Install ApnaKart* / *Apps -> Install this site as an app* |

The installed app has its own icon and window, opens full screen, starts fast, and shows an offline page when there is no internet. Orders, prices, OTPs and locations are never cached: they are always live.

**Updates are automatic.** Deploy a new version and installed apps refresh themselves the next time they open. To force every device to drop its saved files, change `VERSION` in `frontend/public/sw.js`.

### What works where
| Feature | Android | iPhone | Windows |
|---|---|---|---|
| Ordering, shops, orders, OTPs, history | yes | yes | yes |
| Live location sharing (partner) | yes, while the app is open | yes, while the app is open | yes |
| Location when the screen is locked | no (web limit) | no (web limit) | n/a |
| Phone camera for documents | yes | yes | webcam / files |

Live location needs `https://`, location permission, and the app kept open on screen. For tracking that continues with the screen locked, build the native app (section 2) and add a background-location plugin.

## 2. Optional: real store apps (Capacitor)

The `mobile/` folder wraps the same website as a native app. It is separate from the website build, so it never affects your deployment.

**Before anything:** deploy the site, then build the web app with its public API address:
```bash
cd frontend
VITE_API_URL=https://your-domain.com/api npm run build      # Windows PowerShell: $env:VITE_API_URL="https://your-domain.com/api"; npm run build
```
The server already accepts requests from the app (`https://localhost`, `capacitor://localhost`).
Change the app id `in.apnakart.app` in `mobile/capacitor.config.json` to your own (e.g. `com.yourname.apnakart`) **before** the first store upload; it cannot change later.

### Android APK / Play Store
**Easiest, no Android Studio: GitHub Actions.**
1. Push the project to GitHub. Settings -> Secrets and variables -> Actions -> *Variables* -> add `API_URL` = `https://your-domain.com/api`.
2. Actions -> **Build Android app** -> *Run workflow*.
3. Download `ApnaKart-android-apk` from the run. Copy the APK to a phone and install it (allow "install unknown apps").

**With Android Studio (needed for the Play Store):**
```bash
cd mobile
npm install
npm run add:android        # creates android/ and adds location + camera permissions
npm run assets             # icons and splash from mobile/resources
npm run sync               # builds the web app and copies it in
npm run open:android       # opens Android Studio
```
In Android Studio: **Build -> Generate Signed Bundle / APK -> Android App Bundle**, create a keystore (keep it safe), then upload the `.aab` to the Google Play Console (one-time $25 account).

### iPhone / App Store (needs a Mac)
iOS apps can only be built on macOS with Xcode and an Apple Developer account ($99/year).
```bash
cd mobile
npm install
npm run add:ios            # creates ios/ and adds the usage descriptions Apple requires
npm run assets
npm run sync
npm run open:ios           # opens Xcode: set your Team, then Product -> Archive -> Distribute
```
Apple reviews the app: it must offer more than a plain website (login, ordering, delivery tools do), and needs a privacy policy URL.

### Windows
The installed app from section 1 is the normal Windows app. To list it in the **Microsoft Store**, paste your site address into [pwabuilder.com](https://www.pwabuilder.com) and download the Windows package.

## Files added for this
* `frontend/public/manifest.webmanifest`, `sw.js`, `offline.html`, `icons/` - installable web app
* `frontend/src/components/InstallApp.jsx` - the Install bar (Android, Windows, iPhone steps)
* `mobile/` - Capacitor config, permission scripts, icons and splash source
* `.github/workflows/android.yml` - cloud APK build
