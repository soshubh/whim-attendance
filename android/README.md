# WHIM Attendance for Android

Install WHIM-Attendance-1.5.apk on Android 8 or later with Google Play services, Android System WebView and location turned on. Allow installation from your file manager if Android prompts.

1. Install WHIM-Attendance-1.5.apk over the existing app. Sign in to WHIM inside the app and complete your name if prompted. The Office tab connects to the signed-in account automatically.
2. At the office, tap Use my current location and allow precise location. If prompted, turn on Android location services. Wait up to 30 seconds for a recent fix. Alternatively, choose Pin on map. Type at least three characters, then select a suggested address. Add the city to narrow results, or use Search for shorter queries. If suggestions are unavailable, zoom in manually or tap and drag the map to position the orange pin. Zoom to street level and tap Save office. The circle previews the selected radius. Pause automation before changing the office.
3. Choose the radius (150 metres by default) and tap Enable automation. Select Allow all the time for Location in Android settings and return to the app. Confirm the status says Active. Starting inside the radius may log IN immediately.
4. Calendar uses the existing hosted WHIM attendance view. Android may delay transitions by several minutes or miss short visits. Keep location and Wi-Fi scanning enabled and avoid force stopping the app.
5. Pausing stops new events. Pending events continue to sync. Disconnect clears unsent events, office coordinates, the account link and the local web session. Disconnect before changing accounts. Disable any other location automation to avoid duplicate entries.

## Data and reliability

The native geofence uses Google Play services. The saved office position stays on the device. The map uses OpenStreetMap tiles over the internet, which reveals the viewed area to the tile provider. Partial address searches go to Android’s geocoder after a short pause. Coverage varies by device and region. The app posts the token, IN or OUT, detection time and event ID over HTTPS to /api/shortcut/log. The app does not have database credentials. The native app uses the signed-in WebView session to obtain a personal token from the WHIM account state endpoint. Older deployments use the authenticated setup page as a fallback. Calendar logout pauses automation when observed by the app. Background events use the saved token independently of session expiry. The queue retries temporary failures. If a server saves an event but its response is lost, a retry can duplicate it unless the deployed API deduplicates event IDs.

## Build

Use JDK 17, Android platform 35 and build tools 35.0.0. Run ./gradlew assembleRelease from android. Sign app/build/outputs/apk/release/app-release-unsigned.apk with Android apksigner. The original signing material is private in .signing/ on the build Mac. Back it up securely and exclude it from source control and shared archives. Only distribute the signed APK.

