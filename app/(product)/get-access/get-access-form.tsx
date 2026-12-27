import { Playground } from "../../(marketing)/playground";
import { EmailOtpAuthForm } from "../components/email-otp-auth-form";

export function GetAccessForm({
  initialMessage = "",
}: {
  initialMessage?: string;
}) {
  return (
    <main>
      <Playground access>
        <EmailOtpAuthForm initialMessage={initialMessage} />
      </Playground>
    </main>
  );
}
