# WHIM Attendance for Android

Install WHIM-Attendance-1.16.apk on Android 8 or later with Google Play services and location turned on. Allow installation from your file manager if Android prompts.

1. Install WHIM-Attendance-1.16.apk over the existing app. Sign in to WHIM inside the app and complete your name if prompted. The Office tab connects to the signed-in account automatically.
2. At the office, tap Use my current location and allow precise location. If prompted, turn on Android location services. Wait up to 30 seconds for a recent fix. Alternatively, choose Pin on map. Type at least three characters, then select a suggested address. Add the city to narrow results, or use Search for shorter queries. If suggestions are unavailable, zoom in manually or tap and drag the map to position the orange pin. Zoom to street level and tap Save office. The circle previews the selected radius. Pause automation before changing the office.
3. Choose the radius (150 metres by default) and tap Enable automation. Select Allow all the time for Location in Android settings and return to the app. Confirm the status says Active. Starting inside the radius may log IN immediately.
4. Calendar uses the existing hosted WHIM attendance view. Android may delay transitions by several minutes or miss short visits. Keep location and Wi-Fi scanning enabled and avoid force stopping the app.
5. Pausing stops new events. Pending events continue to sync. Disconnect clears unsent events, office coordinates, the account link and the local web session. Disconnect before changing accounts. Disable any other location automation to avoid duplicate entries.

## Data and reliability

The native geofence uses Google Play services. Choose Save office to account to sync the office pin, radius and automation preference via /api/settings/office. Unsynced pins remain local. Sign-out pauses this phone. Signing back in restores synced settings and resumes enabled automation if precise background location is already granted. Disable automation on an old phone before switching to avoid duplicate events. Disconnect clears only local data. The map uses OpenStreetMap tiles over the internet, which reveals the viewed area to the tile provider. Partial address searches go to Android’s geocoder after a short pause. Coverage varies by device and region. The app posts the token, IN or OUT, detection time and event ID over HTTPS to /api/shortcut/log. The app does not have database credentials. Native email sign-in uses the account state API to obtain a personal token. Signing out pauses automation. Background events use the saved token independently of session expiry. The queue retries temporary failures. If a server saves an event but its response is lost, a retry can duplicate it unless the deployed API deduplicates event IDs.

## Appearance and updates

Deploy the Next.js application with /api/appearance before using account sync. Save the preferred theme from the desktop attendance page once to transfer browser preferences. Android reads the latest theme and design tokens when opening or resuming Calendar. The browser refreshes saved settings on focus. A stale save is rejected. Refresh and reapply the change.

Version 1.7 requires signing in again after upgrading from 1.5. Check the Office tab and re-enable automation if paused. Calendar and account screens require a network connection. Native layouts and new interactions ship through APK updates.

## Publishing design changes

Edit the design object in lib/design.ts and deploy the Git revision to production. The attendance website and APK 1.7 check /api/design every 15 seconds while active. The endpoint is public and contains only design data. Never put account data or credentials in it. The Android client uses the last validated configuration offline. A Git revert followed by deployment restores earlier tokens.

Schema 1 supports named background colors, status colors, field radius and height, spacing, chip height, calendar date, weekday and chip text sizes, and mobile summary visibility. Keep existing palette keys stable. Saved custom hex colors override presets. The desktop grid uses larger text and chips. New components and behavior require a compatible APK. Keep serving schema 1 for older clients when adding a new schema.

## Build

Use JDK 17, Android platform 35 and build tools 35.0.0. Run ./gradlew assembleRelease from android. Sign app/build/outputs/apk/release/app-release-unsigned.apk with Android apksigner. The original signing material is private in .signing/ on the build Mac. Back it up securely and exclude it from source control and shared archives. Only distribute the signed APK.

