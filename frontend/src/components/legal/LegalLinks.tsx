import { Link } from "react-router-dom";
import { useI18n } from "@/contexts/LanguageContext";
import { LEGAL_IDS, LEGAL_PATHS } from "@/lib/legal/types";
import { cn } from "@/lib/utils";

/** The five information pages. */
export function LegalLinks({ className }: { className?: string }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t("legal.nav")} className={cn("flex flex-wrap gap-x-5 text-sm text-muted-foreground", className)}>
      {LEGAL_IDS.map((id) => (
        <Link key={id} to={LEGAL_PATHS[id]} className="py-2 underline-offset-4 hover:text-foreground hover:underline">{t(`legal.${id}`)}</Link>
      ))}
    </nav>
  );
}
