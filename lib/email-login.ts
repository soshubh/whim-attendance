export async function submitCode(email: string, token?: string) {
  try {
    const response = await fetch("/api/get-access/code", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, token }),
    });
    const result = await response.json();
    if (response.ok && result.ok) return { error: null };
    return { error: { message: result.error || "Sign-in unavailable." } };
  } catch {
    return { error: { message: "Network error. Try again." } };
  }
}
