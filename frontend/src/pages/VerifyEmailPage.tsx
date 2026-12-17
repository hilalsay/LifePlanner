import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { LanguageToggle } from "@/components/LanguageToggle";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";

/** Landing page for the emailed link: /verify-email?token=… */
export function VerifyEmailPage() {
  const { verifyEmail } = useAuth();
  const { t } = useI18n();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in dev
    started.current = true;
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) {
      setFailed(true);
      return;
    }
    verifyEmail(token)
      .then(() => window.location.replace("/today"))
      .catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="relative flex min-h-screen items-center justify-center bg-background px-4">
      <div className="absolute right-4 top-4">
        <LanguageToggle />
      </div>
      <h1 className="sr-only">Life Planner</h1>
      <Card className="w-full max-w-md">
        <CardContent className="space-y-4 pt-6 text-center" role="status" aria-live="polite">
          {failed ? (
            <>
              <p className="text-sm text-danger">{t("auth.verifyFailed")}</p>
              <Link to="/login" className="text-sm font-medium text-primary hover:underline">
                {t("auth.backToSignIn")}
              </Link>
            </>
          ) : (
            <>
              <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
              <p className="text-sm text-muted-foreground">{t("auth.verifying")}</p>
            </>
          )}
        </CardContent>
      </Card>
    </main>
  );
}
