// Presentation only. Authentication is checked independently.
export function isAndroidClient(agent: string | null) {
  return /\bAndroid\b|WHIMAndroid\//i.test(agent ?? "");
}

export function preferredSetupPlatform(agent: string) {
  if (isAndroidClient(agent)) return "android";
  if (/\b(iPhone|iPad|iPod|Macintosh|Mac OS X)\b/i.test(agent)) return "iphone";
  return null;
}
