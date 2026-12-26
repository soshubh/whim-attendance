# WHIM Attendance for Android

Install WHIM-Attendance.apk on Android 8 or later with Google Play services, Android System WebView and location turned on. Allow installation from your file manager if Android prompts.

1. Open Automation → Open WHIM setup. Sign in and complete your profile. Copy your personal arrival link from Setup. If redirected to the calendar, reopen Setup from Automation after signing in.
2. Return to Automation. Paste your own full HTTPS arrival link from attendance.whimsaas.online. Keep this link private. It lets a device log attendance for you.
3. While at the office, choose Use my current location and allow precise location. Alternatively enter latitude and longitude. Start with a 150 metre radius.
4. Enable automation. Choose Allow all the time for Location in Android permissions and return to tap Enable automation again. If already inside, Android can record an immediate IN.
5. Calendar opens the existing hosted WHIM attendance view. Check the next crossing against this calendar. Android can delay notifications by several minutes or miss short visits. Keep Wi-Fi scanning and location enabled. Avoid force stopping the app.
6. Pause stops new events. Pending events continue to sync when online. Disconnect clears unsent events, the office, the personal link and local web session. Disconnect before changing accounts. Disable any other location automation to avoid double entries.

## Data and reliability

The native geofence uses Google Play services. Office coordinates stay on the device. The app posts the token, IN or OUT, detection time and event ID over HTTPS to /api/shortcut/log. The app does not have database credentials. The calendar and automation are separate sessions. Calendar sign-out does not disconnect the linked shortcut. The queue retries temporary failures. If a server saves an event but its response is lost, a retry can duplicate it unless the deployed API deduplicates event IDs.

## Build

Use JDK 17, Android platform 35 and build tools 35.0.0. Run ./gradlew assembleRelease from android. Sign app/build/outputs/apk/release/app-release-unsigned.apk with Android apksigner. The original signing material is private in .signing/ on the build Mac. Back it up securely and exclude it from source control and shared archives. Only distribute the signed APK.

