import release from "@/release.json";

export const platforms = [
  {
    id: "android",
    name: "Android",
    steps: [
      "Install WHIM on Android 8 or later with Google Play services. Sign in with your email.",
      "Find your office on the map, adjust the pin and set your radius.",
      "Allow precise location all the time and enable automation. WHIM records arrivals and departures in the background.",
    ],
    action: `Download APK · v${release.version}`,
    href: `/WHIM-Attendance-${release.version}.apk`,
  },
  {
    id: "iphone",
    name: "iPhone",
    steps: [
      "Sign in on the web and open Setup to get your private arrival and departure links.",
      "In Apple Shortcuts, create an Arrive automation for your office. Use Get Contents of URL with your arrival link and set the method to POST.",
      "Repeat with Leave and your departure link. Set both automations to run immediately.",
    ],
    action: "Set up iPhone",
    href: "/setup",
  },
];
