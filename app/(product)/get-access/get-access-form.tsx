import { ArrowRightIcon, EmailOtpAuthForm } from "../components/email-otp-auth-form";

export function GetAccessForm({ initialMessage = "" }: { initialMessage?: string }) {
  return (
    <EmailOtpAuthForm
      title="Access WHIM attendance"
      description="Enter your email for a one-time code."
      shouldCreateUser={true}
      redirectPath="/attendance"
      flowLabel="sign-in"
      submitCtaMode="inline"
      sendLabel={<ArrowRightIcon />}
      verifyLabel="Continue"
      links={[]}
      initialMessage={initialMessage}
    />
  );
}
