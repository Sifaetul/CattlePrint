# CattlePrint Android demo

This is the Bangla and English Capacitor app for PraniSheba. The Flutter client and FastAPI service elsewhere in this repository are a separate implementation.

## On your phone

Download the APK attached to the GitHub release. It appears as **CattlePrint Demo** and can be installed alongside an older CattlePrint APK. The APK is built in release mode and signed with a development certificate for sideloading.

For the booth demo, open **Settings → Offline Demo Mode → Save Settings**, then open **Scan**. Select **DEMO-01** or **DEMO-02** and tap **Verify Identity**. The same two records appear in **Herd**. The demo recognizes the supplied image files, including the copies bundled in the app. A new photo or a changed copy requires a working biometric service.

For API testing, select **PraniSheba API Mode**, leave the Android default address in place, enter your sandbox key and tap **Test & Save Connection (Free)**. The app saves the tested connection and uses it for photo enrollment and scanning. PraniSheba sandbox responses are fixed samples. The sandbox consumes no tokens and does not persist enrollments or analyze the photos.

Keep live keys on an authorized device or trusted server. The built app contains no default key. Do not put keys in source files or a client-side environment variable.

## Build and check

Use Node 22 or newer, JDK 21 and Android SDK 36. From this folder:

```sh
npm ci
npm test
npm run verify:i18n
npm run cap:sync
cd android
./gradlew -PdemoApk assembleRelease
```

On Windows, run `gradlew.bat -PdemoApk assembleRelease` in the Android folder. The APK at `android/app/build/outputs/apk/release/app-release-unsigned.apk` must be signed before installation. Remove `-PdemoApk` to build the original application ID with your own signing configuration.

The web client uses the same-origin `/api/pranisheba` proxy. Set the optional server key via `PRANISHEBA_API_KEY` on a trusted server or use the Settings field. See [PraniSheba’s sandbox guide](https://portal.central.pranisheba.com.bd/docs/sandbox/).
