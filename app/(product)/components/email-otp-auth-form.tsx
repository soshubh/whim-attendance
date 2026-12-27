"use client";

import { isAndroidClient } from "@/lib/attendance-platform";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";

import { submitCode } from "@/lib/email-login";
import { AuthFormShell } from "./auth-form-shell";

const OTP_LENGTH = 6;
const OTP_RESEND_COOLDOWN = 30;

export function ArrowRightIcon() {
  return (
    <HugeiconsIcon
      icon={ArrowRight01Icon}
      strokeWidth={2.2}
      className="size-5 shrink-0"
    />
  );
}

function getRequestErrorMessage(
  message: string,
  shouldCreateUser: boolean,
  flowLabel: string,
) {
  const normalized = message.toLowerCase();

  if (
    normalized.includes("too many requests") ||
    normalized.includes("rate limit") ||
    normalized.includes("security purposes") ||
    normalized.includes("over_email_send_rate_limit")
  ) {
    return "Too many code requests. Wait a moment and try again.";
  }

  if (
    normalized.includes("email rate limit exceeded") ||
    normalized.includes("email link is invalid") ||
    normalized.includes("otp_disabled")
  ) {
    return "Too many sign-in attempts for this email. Wait a moment and try again.";
  }

  if (!shouldCreateUser && normalized.includes("signups not allowed")) {
    return "We could not find a WHIM account for that email.";
  }

  if (shouldCreateUser && normalized.includes("email address not authorized")) {
    return "This email cannot create a WHIM account right now.";
  }

  if (
    normalized.includes("disabled from admin side") ||
    normalized.includes("account has been disabled") ||
    normalized.includes("account disabled")
  ) {
    return "Your account has been disabled from the admin side.";
  }

  if (
    normalized.includes("smtp") ||
    normalized.includes("email provider") ||
    normalized.includes("send email") ||
    normalized.includes("failed to send") ||
    normalized.includes("error sending") ||
    normalized.includes("email address is invalid")
  ) {
    return "We could not deliver your sign-in code email right now. Please try again in a moment.";
  }

  if (
    normalized.includes("fetch failed") ||
    normalized.includes("network") ||
    normalized.includes("network request failed") ||
    normalized.includes("failed to fetch")
  ) {
    return "Network issue while sending your sign-in code. Check your connection and try again.";
  }

  return `We could not send your ${flowLabel} code right now. ${message || "Please try again."}`;
}

function getVerifyErrorMessage(message: string, flowLabel: string) {
  const normalized = message.toLowerCase();

  if (
    normalized.includes("token has expired") ||
    normalized.includes("invalid otp") ||
    normalized.includes("expired") ||
    normalized.includes("invalid")
  ) {
    return `This ${flowLabel} code is invalid or expired. Request a new one and try again.`;
  }

  if (
    normalized.includes("too many requests") ||
    normalized.includes("rate limit") ||
    normalized.includes("security purposes")
  ) {
    return `Too many ${flowLabel} attempts. Wait a moment and try again.`;
  }

  if (
    normalized.includes("disabled from admin side") ||
    normalized.includes("account has been disabled") ||
    normalized.includes("account disabled")
  ) {
    return "Your account has been disabled from the admin side.";
  }

  if (
    normalized.includes("fetch failed") ||
    normalized.includes("network") ||
    normalized.includes("network request failed") ||
    normalized.includes("failed to fetch")
  ) {
    return `Network issue while verifying your ${flowLabel} code. Please try again.`;
  }

  return `We could not verify your ${flowLabel} code right now. ${message || "Please try again."}`;
}

function normalizeOtpInput(value: string) {
  return value.replace(/\D/g, "").slice(0, OTP_LENGTH);
}

function setupDestination() {
  return isAndroidClient(navigator.userAgent) ? "/attendance" : "/setup";
}

export function EmailOtpAuthForm({
  initialMessage,
}: {
  initialMessage: string;
}) {
  const flowLabel = "sign-in";
  const shouldCreateUser = true;
  const redirectPath = "/attendance";
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [codeSentTo, setCodeSentTo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [success, setSuccess] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);
  const [fullName, setFullName] = useState("");
  const [needsName, setNeedsName] = useState(false);
  const [savingName, setSavingName] = useState(false);

  const isOtpStep = codeSentTo.length > 0;
  const isNameStep = needsName;
  useEffect(() => {
    if (resendCooldown <= 0) {
      return;
    }

    const timeout = window.setTimeout(() => {
      setResendCooldown((current) => Math.max(0, current - 1));
    }, 1000);

    return () => window.clearTimeout(timeout);
  }, [resendCooldown]);

  function resetToEmailStep() {
    setCodeSentTo("");
    setToken("");
    setFullName("");
    setNeedsName(false);
    setSuccess("");
    setResendCooldown(0);
  }

  function showAuthError(message: string) {
    toast.error(message, { id: "auth-error" });
  }

  async function requestCode(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const normalizedEmail = email.trim().toLowerCase();

    if (!normalizedEmail) {
      showAuthError("Enter your email first.");
      return;
    }

    setSubmitting(true);
    setCodeSentTo(normalizedEmail);
    setToken("");
    setSuccess(`Sending a one-time code to ${normalizedEmail}...`);
    setResendCooldown(OTP_RESEND_COOLDOWN);

    const { error: requestError } = await submitCode(normalizedEmail);

    if (requestError) {
      setCodeSentTo("");
      showAuthError(
        getRequestErrorMessage(
          requestError.message,
          shouldCreateUser,
          flowLabel,
        ),
      );
      setSuccess("");
      setResendCooldown(0);
      setSubmitting(false);
      return;
    }

    setSuccess("");
    setSubmitting(false);
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (token.length !== OTP_LENGTH) {
      showAuthError(`Enter the ${OTP_LENGTH}-digit code from your email.`);
      return;
    }

    setVerifying(true);
    setSuccess("");

    const { error: verifyError } = await submitCode(codeSentTo, token);

    if (verifyError) {
      showAuthError(getVerifyErrorMessage(verifyError.message, flowLabel));
      setVerifying(false);
      return;
    }

    const stateResponse = await fetch("/api/get-access/state", {
      method: "GET",
      cache: "no-store",
    });

    const statePayload = (await stateResponse.json().catch(() => ({}))) as {
      next?: "name" | "setup" | "dashboard" | "admin";
      error?: string;
    };

    if (!stateResponse.ok) {
      if (stateResponse.status === 403) {
        await fetch("/logout");
      }
      showAuthError(
        statePayload.error ?? "We could not continue your access flow.",
      );
      setVerifying(false);
      return;
    }

    setVerifying(false);

    if (statePayload.next === "name") {
      setNeedsName(true);
      return;
    }

    router.replace(
      statePayload.next === "setup"
        ? setupDestination()
        : statePayload.next === "admin"
          ? "/admin"
          : redirectPath,
    );
  }

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const normalizedName = fullName.trim();

    if (!normalizedName) {
      showAuthError("Enter your full name first.");
      return;
    }

    setSavingName(true);

    const response = await fetch("/api/get-access/profile", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ fullName: normalizedName }),
    });

    const payload = (await response.json().catch(() => ({}))) as {
      error?: string;
    };

    if (!response.ok) {
      showAuthError(payload.error ?? "We could not save your name.");
      setSavingName(false);
      return;
    }

    router.replace(setupDestination());
  }

  const busy = submitting || verifying || savingName;
  const step = isNameStep ? "name" : isOtpStep ? "code" : "email";
  const title = isNameStep
    ? "What’s your name?"
    : isOtpStep
      ? "Check your inbox"
      : "Continue to WHIM";
  const description = isNameStep
    ? "Add your name to finish setting up your account."
    : isOtpStep
      ? success || `Enter the six-digit code we sent to ${codeSentTo}.`
      : "Enter your email to sign in or create an account. We’ll send you a one-time code.";
  return (
    <AuthFormShell title={title} description={description}>
      {initialMessage && !isOtpStep && <p role="status">{initialMessage}</p>}
      <form
        key={step}
        onSubmit={isNameStep ? saveName : isOtpStep ? verifyCode : requestCode}
      >
        <label htmlFor="access-input">
          {isNameStep
            ? "Full name"
            : isOtpStep
              ? "Verification code"
              : "Email address"}
        </label>
        {isNameStep ? (
          <input
            id="access-input"
            autoFocus
            autoComplete="name"
            placeholder="Your full name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
        ) : isOtpStep ? (
          <input
            id="access-input"
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="6-digit code"
            maxLength={OTP_LENGTH}
            value={token}
            onChange={(e) => setToken(normalizeOtpInput(e.target.value))}
            required
          />
        ) : (
          <input
            id="access-input"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        )}
        <button type="submit" disabled={busy}>
          {submitting
            ? "Sending…"
            : verifying
              ? "Verifying…"
              : savingName
                ? "Saving…"
                : isNameStep
                  ? "Save and continue"
                  : isOtpStep
                    ? "Verify code"
                    : "Send code"}
          <ArrowRightIcon />
        </button>
        {isOtpStep && !isNameStep && (
          <div>
            <button type="button" disabled={busy} onClick={resetToEmailStep}>
              Edit email
            </button>
            <button
              type="button"
              disabled={busy || resendCooldown > 0}
              onClick={() => void requestCode()}
            >
              {resendCooldown ? `Resend in ${resendCooldown}s` : "Resend code"}
            </button>
          </div>
        )}
      </form>
    </AuthFormShell>
  );
}
