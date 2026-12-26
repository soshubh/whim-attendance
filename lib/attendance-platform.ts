// Presentation only. Authentication is checked independently.
export function isAndroidClient(agent: string | null) {
  return /\bAndroid\b|WHIMAndroid\//i.test(agent ?? "");
}
