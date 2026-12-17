import { cn } from "@/lib/utils";
import { useI18n } from "@/contexts/LanguageContext";

/** Shown while a page's code loads. The spinner waits a moment, so fast loads don't flicker. */
export function PageLoader({ fullScreen }: { fullScreen?: boolean }) {
  const { t } = useI18n();
  return (
    <div role="status" className={cn("flex items-center justify-center", fullScreen ? "h-screen" : "h-64")}>
      <div className="delayed-show">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" aria-hidden />
      </div>
      <span className="sr-only">{t("common.loading")}</span>
    </div>
  );
}
