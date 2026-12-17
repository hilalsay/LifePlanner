import { useEffect } from "react";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { LanguageToggle } from "@/components/LanguageToggle";
import { LegalBlocks } from "@/components/legal/LegalBlocks";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";
import { dateLocale } from "@/lib/dateLocale";
import { legalEn } from "@/lib/legal/en";
import { CONSENT_VERSION, LEGAL_UPDATED, NOTICE_VERSION } from "@/lib/legal/meta";
import { legalTr } from "@/lib/legal/tr";
import type { LegalId } from "@/lib/legal/types";

/** Privacy notice, health consent, cookies, terms and help: open to everybody, signed in or not. */
export function LegalPage({ id }: { id: LegalId }) {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const doc = (lang === "tr" ? legalTr : legalEn)[id];

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  useEffect(() => {
    document.title = `${doc.title} · Life Planner`;
  }, [doc]);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b">
        <div className="mx-auto flex h-16 max-w-4xl items-center gap-2 px-4 sm:px-6">
          <Link to={user ? "/today" : "/"} className="mr-auto flex items-center gap-2.5">
            <img src="/android-chrome-192x192.png" alt="" className="h-7 w-7 rounded-lg dark:invert" />
            <span className="font-display text-lg font-semibold">Life Planner</span>
          </Link>
          <LanguageToggle />
          <Button asChild variant="outline" size="sm">
            <Link to={user ? "/today" : "/login"}>{user ? t("legal.backToApp") : t("auth.signIn")}</Link>
          </Button>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8 leading-relaxed sm:px-6 sm:py-12">
        <h1 className="text-balance font-display text-3xl font-semibold leading-tight sm:text-4xl">{doc.title}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("legal.version", {
            v: id === "consent" ? CONSENT_VERSION : NOTICE_VERSION,
            date: format(parseISO(LEGAL_UPDATED), "d MMMM yyyy", { locale: dateLocale(lang) }),
          })}
        </p>
        <p className="mt-5 max-w-[60ch] text-lg">{doc.lead}</p>
        {doc.sections.map((s) => (
          <section key={s.h} className="mt-9 space-y-3">
            <h2 className="font-display text-xl font-semibold">{s.h}</h2>
            <LegalBlocks body={s.body} />
          </section>
        ))}
      </main>
      <footer className="border-t">
        <LegalLinks className="mx-auto max-w-4xl px-4 py-5 sm:px-6" />
      </footer>
    </div>
  );
}
