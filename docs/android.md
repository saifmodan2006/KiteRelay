# Android volunteer shifts

KiteRelay Field is a signed Android 10+ companion for location sharing. The browser remains available for assignments, reports and the dispatcher console. A phone shift uses Android's [location foreground service](https://developer.android.com/develop/background-work/services/fgs/service-types#location) started from a visible activity. The app requests precise location while in use and visible notifications. It has no always-on location permission, advertising SDK, subscription, boot receiver or automatic restart.

## Starting and ending a shift

1. Run the updated local API and [dispatcher dashboard](http://127.0.0.1:4173/#Operations). Use the team HTTPS address from [Wi-Fi setup](mobile.md) or [mobile-data setup](remote.md). The latter uses Cloudflare and requires internet connectivity. Both listeners are opt-in. For Wi-Fi, install only the laptop's public test certificate as described in the Wi-Fi guide.
2. Transfer the signed android/KiteRelay-Field.apk to the phone using a trusted channel. The release package is org.kiterelay.field. Install it using Android's package installer. Keep system security checks enabled. The APK is local and ignored by Git.
3. Stop any existing browser sharing for this account. Enter the team URL, individual volunteer username and password. Read the notice, tick the unchecked consent box and tap **Start sharing**. Allow precise location while using the app and allow notifications. Denial keeps sharing off. Leave notifications enabled so the Stop control remains available.
4. Switch apps or lock the screen. Look for **Location sharing on**. A waiting message means a usable GPS reading has not yet arrived. Select the volunteer's GPS badge on the dispatcher dashboard. Positions are rounded to three decimal places, so short walks may stay within one displayed position. The timestamp and accuracy show the latest reading. GPS can take time indoors.
5. Use **Stop sharing** in the app or notification. Removing the app task stops the service. The app never resumes sharing after a process restart. Every new shift requires consent. Browser and companion sessions are separate.

The service starts GPS only after volunteer authentication and a successful background consent grant. Android requests readings roughly every ten seconds while the service runs. Readings older than 14 seconds or with reported accuracy worse than 250 m are skipped. The client and API each cap background consent at one hour. The app stores no password, token, coordinate queue or route history on disk. The server holds only the latest rounded position in memory. When a send fails the service stops. If the phone loses connectivity, is force-stopped or cannot deliver withdrawal, the last point expires in 60 seconds by default, at most 120 seconds, and never later than the shift deadline. Permission loss can cause Android to kill the app before withdrawal. Battery policy, device restrictions, GPS signal and mobile coverage can interrupt delivery. Normal mobile data charges can apply.

## Build

Use Java 17, Gradle 8.13, Android Gradle Plugin 8.11.1, Android SDK 36 and build-tools 35.0.0. Set ANDROID_HOME and JAVA_HOME, with Java, keytool and Gradle on PATH. From the repository root on Windows with PowerShell 7, run the following.

~~~powershell
gradle -p android :app:assembleRelease
./tools/sign-field.ps1
~~~

The script signs and verifies the APK. It creates a dedicated key under %LOCALAPPDATA%/KiteRelay/field-signing on first run. Its password is protected with Windows DPAPI. Preserve the key and account access for future updates. Never distribute the signing directory. For an update increment versionCode and sign with the same key.

## Isolated emulator test

The test clears only org.kiterelay.field.test on a disposable emulator named KiteRelay_API35 at emulator-5562. Use an Android 35 Google APIs x86_64 image, English locale, swipe lock, 720×1440 resolution and density 270. The test changes emulator lock settings. Do not reuse an existing personal device. Use an activated Python environment with requirements-dev.txt, DynamoDB Local, a current dist build and free ports 8045 and 8444.

~~~powershell
python -c "from tools.mobile import certificates; from api.accounts import directory; from ipaddress import ip_address; certificates(directory/'mobile'/'127.0.0.1',ip_address('127.0.0.1'))"
New-Item -ItemType Directory -Force android/app/src/emulator/res/raw
Copy-Item "$env:LOCALAPPDATA/KiteRelay/mobile/127.0.0.1/KiteRelay-Android.crt" android/app/src/emulator/res/raw/test_ca.crt
gradle -p android -PemulatorTest :app:assembleDebug
adb -s emulator-5562 install -r android/app/build/outputs/apk/debug/app-debug.apk
python -m tests.android_shift
~~~

The debug-only test overlay trusts the generated test CA and connects through ADB reverse to an isolated HTTPS gateway. It uses temporary credentials, a disposable board and simulated GPS. It verifies default-off behavior, voluntary start, updates on the launcher and with the display off and keyguard showing, notification withdrawal and absence of subsequent fixes. The release APK excludes this test trust configuration. The signed release was separately installed, launched and tested with location and notification permission denied on the emulator. Physical phones and real carrier networks have not been tested.
