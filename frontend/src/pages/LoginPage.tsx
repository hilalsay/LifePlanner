import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { LanguageToggle } from "@/components/LanguageToggle";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { Linked } from "@/components/legal/Linked";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";

/** Sign-in and sign-up are the same step: Google. `signUp` only changes the words. */
export function LoginPage({ signUp }: { signUp?: boolean }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [error] = useState(() => new URLSearchParams(window.location.search).get("error"));

  useEffect(() => {
    document.title = `${t(signUp ? "auth.createAccount" : "auth.signIn")} · Life Planner`;
  }, [signUp, t]);

  if (user) return <Navigate to="/today" replace />;

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 py-16">
      <div className="absolute right-4 top-4">
        <LanguageToggle />
      </div>
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-1 pb-4">
          <Link to="/" className="mx-auto mb-2 flex items-center gap-2">
            <img src="/android-chrome-192x192.png" alt="" className="h-6 w-6 rounded dark:invert" />
            <span className="text-xl font-bold tracking-tight">Life Planner</span>
          </Link>
          <CardTitle as="h1" className="text-center text-2xl">{t(signUp ? "auth.createAccount" : "auth.signIn")}</CardTitle>
          <p className="text-center text-sm text-muted-foreground">{t(signUp ? "auth.createSubtitle" : "auth.signInSubtitle")}</p>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-danger">
              {t(error === "account_disabled" ? "auth.accountDisabled" : "auth.oauthFailed")}
            </p>
          )}
          <p className="text-sm leading-relaxed"><Linked text={t("auth.noticeBefore")} /></p>
          <Button variant="outline" className="h-11 w-full" onClick={() => { window.location.href = "/api/v1/auth/google"; }}>
            <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
            </svg>
            {t("auth.continueGoogle")}
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">{t("auth.formerEmail")}</p>
        </CardContent>
      </Card>
      <LegalLinks className="max-w-md justify-center" />
    </main>
  );
}
