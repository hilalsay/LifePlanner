import { useState } from "react";
import { MailCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";

interface Props {
  email: string;
  /** Optional lead-in shown above the usual "we sent a link" text. */
  intro?: string;
  onBack?: () => void;
}

/** "Check your inbox" state with a resend button, shared by sign-up and sign-in. */
export function CheckEmailPanel({ email, intro, onBack }: Props) {
  const { resendVerification } = useAuth();
  const { t, lang } = useI18n();
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "limited" | "error">("idle");

  async function resend() {
    setStatus("sending");
    try {
      await resendVerification(email, lang);
      setStatus("sent");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      setStatus(msg.startsWith("Too many requests") ? "limited" : "error");
    }
  }

  return (
    <div className="space-y-4 text-center" role="status" aria-live="polite">
      <MailCheck className="mx-auto h-10 w-10 text-primary" aria-hidden="true" />
      <h2 className="text-lg font-semibold">{t("auth.checkEmailTitle")}</h2>
      {intro && <p className="text-sm">{intro}</p>}
      <p className="text-sm text-muted-foreground">{t("auth.checkEmailBody", { email })}</p>
      <p className="text-xs text-muted-foreground">{t("auth.checkEmailHint")}</p>

      {status === "sent" && <p className="text-sm text-primary">{t("auth.resent")}</p>}
      {status === "limited" && <p className="text-sm text-danger">{t("auth.tooManyRequests")}</p>}
      {status === "error" && <p className="text-sm text-danger">{t("auth.signInFailed")}</p>}

      <Button type="button" variant="outline" className="w-full" onClick={resend} disabled={status === "sending"}>
        {status === "sending" ? t("auth.resending") : t("auth.resendEmail")}
      </Button>
      {onBack ? (
        <button type="button" onClick={onBack} className="text-sm font-medium text-primary hover:underline">
          {t("auth.backToSignIn")}
        </button>
      ) : (
        <a href="/login" className="block text-sm font-medium text-primary hover:underline">
          {t("auth.backToSignIn")}
        </a>
      )}
    </div>
  );
}
