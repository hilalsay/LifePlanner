import { ErrorState } from "@/components/ui/state";
import { useI18n } from "@/contexts/LanguageContext";

/** Takes the place of a page whose code could not be downloaded. */
export function PageLoadError() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-md p-4">
      <ErrorState message={t("common.pageLoadFailed")} retryLabel={t("common.reload")} onRetry={() => window.location.reload()} />
    </div>
  );
}
