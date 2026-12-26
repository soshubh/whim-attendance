"use client";

import { isAndroidClient } from "@/lib/attendance-platform";


import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, type ReactNode, useEffect, useState } from "react";
import { toast } from "sonner";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowReloadHorizontalIcon,
  ArrowRight01Icon,
  Edit02Icon,
} from "@hugeicons/core-free-icons";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { submitCode } from "@/lib/email-login";
import { AuthFormShell } from "./auth-form-shell";

const OTP_LENGTH = 6;
const OTP_RESEND_COOLDOWN = 30;

type LinkItem = {
  href: string;
  label: string;
};

type EmailOtpAuthFormProps = {
  title: string;
  description: string;
  shouldCreateUser: boolean;
  redirectPath: string;
  flowLabel: string;
  submitCtaMode?: "stacked" | "inline";
  hideEmailSubmitButton?: boolean;
  emailLabel?: string;
  emailPlaceholder?: string;
  sendLabel?: ReactNode;
  verifyLabel?: ReactNode;
  links: LinkItem[];
  initialMessage?: string;
};

export function ArrowRightIcon() {
  return <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2.2} className="size-5 shrink-0" />;
}

function ResendIcon({ className = "" }: { className?: string }) {
  return (
    <HugeiconsIcon
      icon={ArrowReloadHorizontalIcon}
      strokeWidth={2.1}
      className={`size-5 shrink-0 ${className}`}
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
  title,
  description,
  shouldCreateUser,
  redirectPath,
  flowLabel,
  submitCtaMode = "stacked",
  hideEmailSubmitButton = false,
  emailLabel = "",
  emailPlaceholder = "Enter your email",
  sendLabel = "Send code",
  verifyLabel = "Verify code",
  links,
  initialMessage = "",
}: EmailOtpAuthFormProps) {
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
  const hasEmailInput = email.trim().length > 0;
  const hasOtpInput = token.trim().length > 0;
  const hasNameInput = fullName.trim().length > 0;
  const showInlineEmailSubmit = hasEmailInput && !submitting;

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
      showAuthError(getRequestErrorMessage(requestError.message, shouldCreateUser, flowLabel));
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
      showAuthError(statePayload.error ?? "We could not continue your access flow.");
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

  return (
    <AuthFormShell title={title} description={description}>
      {initialMessage ? <div className="app-success">{initialMessage}</div> : null}
      {success && !isOtpStep ? <div className="app-success">{success}</div> : null}

      <div className="grid gap-[var(--foundation-space-20)]">
        {!isOtpStep ? (
          <>
            <form className="grid gap-[var(--foundation-space-20)]" onSubmit={requestCode}>
              <label className="grid gap-[var(--foundation-space-12)]">
                {emailLabel ? (
                  <span className="text-[length:var(--foundation-type-14)] font-medium text-[color:var(--foundation-neutral-700)]">
                    {emailLabel}
                  </span>
                ) : null}
                {submitCtaMode === "inline" && !hideEmailSubmitButton ? (
                  <div className="relative overflow-hidden rounded-[var(--foundation-radius-full)] border border-[color:var(--foundation-stroke-neutral)] bg-[color:var(--foundation-neutral-100)]">
                    <Input
                      type="email"
                      value={email}
                      onChange={(event) => setEmail(event.target.value)}
                      placeholder={emailPlaceholder}
                      className={`min-h-[var(--foundation-space-60)] rounded-[var(--foundation-radius-full)] border-transparent bg-transparent px-[var(--foundation-space-20)] text-[length:var(--foundation-type-16)] shadow-none transition-[padding] duration-300 ease-out focus-visible:border-transparent focus-visible:ring-0 md:text-[length:var(--foundation-type-16)] ${
                        showInlineEmailSubmit
                          ? "pr-[calc(var(--foundation-space-60)+var(--foundation-space-20))]"
                          : "pr-[var(--foundation-space-20)]"
                      }`}
                      required
                    />
                    <Button
                      type="submit"
                      variant="primary"
                      disabled={submitting}
                      className={`absolute right-0 top-1/2 size-[var(--foundation-space-60)] rounded-[var(--foundation-radius-full)] border-[3px] border-white px-0 transition-all duration-300 ease-out ${
                        showInlineEmailSubmit
                          ? "-translate-y-1/2 scale-100 opacity-100"
                          : "-translate-y-1/2 translate-x-[calc(var(--foundation-space-12)+4px)] scale-90 opacity-0 pointer-events-none"
                      }`}
                      aria-label={typeof sendLabel === "string" ? sendLabel : `Send ${flowLabel} code`}
                    >
                      <span className={submitting ? "animate-pulse" : ""}>{sendLabel}</span>
                    </Button>
                  </div>
                ) : (
                  <Input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder={emailPlaceholder}
                    className="min-h-[56px] rounded-[var(--foundation-radius-16)] border-[color:var(--foundation-stroke-neutral)] bg-white/96 px-[var(--foundation-space-16)] text-[length:var(--foundation-type-16)] md:text-[length:var(--foundation-type-16)]"
                    required
                  />
                )}
              </label>

              {!hideEmailSubmitButton && submitCtaMode !== "inline" ? (
                <Button
                  type="submit"
                  variant="primary"
                  width="full"
                  disabled={submitting}
                >
                  {submitting ? "Sending code..." : sendLabel}
                </Button>
              ) : null}
            </form>

          </>
        ) : isNameStep ? (
          <form className="grid gap-[var(--foundation-space-20)]" onSubmit={saveName}>
            <div className="grid gap-[var(--foundation-space-12)]">
              <p className="text-[length:var(--foundation-type-14)] leading-[1.6] text-[color:var(--foundation-neutral-700)]">
                Add your name once to finish access.
              </p>
              <div className="relative overflow-hidden rounded-[var(--foundation-radius-full)] border border-[color:var(--foundation-stroke-neutral)] bg-[color:var(--foundation-neutral-100)]">
                <Input
                  type="text"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="Enter your full name"
                  className={`min-h-[var(--foundation-space-60)] rounded-[var(--foundation-radius-full)] border-transparent bg-transparent px-[var(--foundation-space-20)] text-[length:var(--foundation-type-16)] shadow-none transition-[padding] duration-300 ease-out focus-visible:border-transparent focus-visible:ring-0 md:text-[length:var(--foundation-type-16)] ${
                    hasNameInput
                      ? "pr-[calc(var(--foundation-space-60)+var(--foundation-space-20))]"
                      : "pr-[var(--foundation-space-20)]"
                  }`}
                  required
                />
                <Button
                  type="submit"
                  variant="primary"
                  disabled={savingName}
                  className={`absolute right-0 top-1/2 size-[var(--foundation-space-60)] rounded-[var(--foundation-radius-full)] border-[3px] border-white px-0 transition-all duration-300 ease-out ${
                    hasNameInput
                      ? "-translate-y-1/2 scale-100 opacity-100"
                      : "-translate-y-1/2 translate-x-[calc(var(--foundation-space-12)+4px)] scale-90 opacity-0 pointer-events-none"
                  }`}
                  aria-label="Save your name"
                >
                  <span className={savingName ? "animate-pulse" : ""}>
                    <ArrowRightIcon />
                  </span>
                </Button>
              </div>
            </div>
          </form>
        ) : (
          <form className="grid gap-[var(--foundation-space-24)]" onSubmit={verifyCode}>
            <div className="grid gap-[var(--foundation-space-12)]">
              <div className="flex items-center gap-[var(--foundation-space-8)] text-[length:var(--foundation-type-16)] leading-[1.5] text-[color:var(--foundation-neutral-700)]">
                <p>
                  Enter the code sent to{" "}
                  <span className="font-medium text-[color:var(--foundation-color-text)]">
                    {codeSentTo}
                  </span>
                </p>
                <button
                  type="button"
                  onClick={resetToEmailStep}
                  disabled={verifying || submitting}
                  className="inline-flex size-[var(--foundation-space-24)] shrink-0 items-center justify-center rounded-[var(--foundation-radius-full)] text-[color:var(--foundation-neutral-700)] transition-colors hover:text-[color:var(--foundation-color-text-inverse)] disabled:pointer-events-none disabled:opacity-50"
                  aria-label="Edit email"
                >
                  <HugeiconsIcon icon={Edit02Icon} strokeWidth={2.1} className="size-4 shrink-0" />
                </button>
              </div>
              <div className="relative overflow-hidden rounded-[var(--foundation-radius-full)] border border-[color:var(--foundation-stroke-neutral)] bg-[color:var(--foundation-neutral-100)]">
                <Input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={token}
                  onChange={(event) => setToken(normalizeOtpInput(event.target.value))}
                  placeholder="Enter 6-digit code"
                  className={`min-h-[var(--foundation-space-60)] rounded-[var(--foundation-radius-full)] border-transparent bg-transparent px-[var(--foundation-space-20)] text-[length:var(--foundation-type-16)] shadow-none transition-[padding] duration-300 ease-out focus-visible:border-transparent focus-visible:ring-0 md:text-[length:var(--foundation-type-16)] ${
                    hasOtpInput
                      ? "pr-[calc((var(--foundation-space-60)*2)+var(--foundation-space-20))]"
                      : "pr-[var(--foundation-space-20)]"
                  }`}
                  maxLength={OTP_LENGTH}
                  required
                />
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => void requestCode()}
                  disabled={submitting || verifying || resendCooldown > 0}
                  className={`absolute top-1/2 size-[var(--foundation-space-60)] rounded-[var(--foundation-radius-full)] border-[3px] border-white px-0 transition-all duration-300 ease-out ${
                    hasOtpInput
                      ? "right-[var(--foundation-space-60)] -translate-y-1/2 scale-100 opacity-100"
                      : "right-0 -translate-y-1/2 scale-100 opacity-100"
                  }`}
                  aria-label="Resend code"
                >
                  {resendCooldown > 0 ? (
                    <span className="text-[length:var(--foundation-type-12)] font-medium tabular-nums text-[color:var(--foundation-neutral-700)]">
                      {resendCooldown}s
                    </span>
                  ) : (
                    <ResendIcon />
                  )}
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={verifying || submitting}
                  className={`absolute right-0 top-1/2 z-10 size-[var(--foundation-space-60)] rounded-[var(--foundation-radius-full)] border-[3px] border-white px-0 transition-all duration-300 ease-out ${
                    hasOtpInput
                      ? "-translate-y-1/2 scale-100 opacity-100"
                      : "-translate-y-1/2 translate-x-full scale-90 opacity-0 pointer-events-none"
                  }`}
                  aria-label={typeof verifyLabel === "string" ? verifyLabel : `Verify ${flowLabel} code`}
                >
                  <span className={verifying ? "animate-pulse" : ""}>
                    <ArrowRightIcon />
                  </span>
                </Button>
              </div>
            </div>
          </form>
        )}
      </div>

      {links.length ? (
        <div
          className={`flex flex-wrap pt-1 ${
            links.length === 2
              ? "w-full items-center justify-between gap-[var(--foundation-space-16)]"
              : "gap-[var(--foundation-space-16)]"
          }`}
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="text-[length:var(--foundation-type-14)] text-[color:var(--foundation-neutral-700)] no-underline transition-colors hover:text-[color:var(--foundation-color-text-inverse)]"
            >
              {link.label}
            </Link>
          ))}
        </div>
      ) : null}
    </AuthFormShell>
  );
}
