import { useState } from "react";
import { Download, Loader2, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";
import { accountApi, privacyApi } from "@/lib/api";
import { HealthConsentDialog } from "./HealthConsentDialog";

/** Give or withdraw the consent; with older records and no consent yet: consent, download or delete them. */
export function HealthPrivacy() {
  const { user, setUser } = useAuth();
  const { t, lang } = useI18n();
  const [asking, setAsking] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!user) return null;
  const { health_consent: on, has_health_data: hasData } = user;

  const remove = async () => {
    setBusy(true);
    setError(false);
    try {
      setUser(await privacyApi.withdrawHealthConsent(lang));
      setConfirming(false);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 text-sm">
      <p>{t(on ? "health.on" : hasData ? "health.hidden" : "health.off")}</p>
      {!confirming && (
        <div className="flex flex-wrap gap-2">
          {!on && <Button variant="outline" size="sm" onClick={() => setAsking(true)}>{t("health.open")}</Button>}
          {(on || hasData) && (
            <Button asChild variant="outline" size="sm">
              <a href={accountApi.exportUrl} download><Download className="mr-2 h-4 w-4" aria-hidden />{t("health.download")}</a>
            </Button>
          )}
          {(on || hasData) && (
            <Button variant="outline" size="sm" onClick={() => setConfirming(true)}>
              {t(on ? "health.withdraw" : "health.delete")}
            </Button>
          )}
        </div>
      )}
      {confirming && (
        <div className="space-y-3 rounded-lg border border-danger/40 bg-danger-soft/40 p-3">
          <p>{t("health.deleteWarning")}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="destructive" disabled={busy} onClick={remove}>
              {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="mr-2 h-4 w-4" aria-hidden />}
              {t(on ? "health.withdrawConfirm" : "health.deleteConfirm")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>{t("common.cancel")}</Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-danger">{t("common.saveError")}</p>}
      {asking && <HealthConsentDialog onClose={() => setAsking(false)} />}
    </div>
  );
}
