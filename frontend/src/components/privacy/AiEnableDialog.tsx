import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Linked } from "@/components/legal/Linked";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";
import { privacyApi } from "@/lib/api";
import { Dialog } from "./Dialog";

/** Says what goes where before the AI features are switched on. A setting of the app, not a consent under KVKK. */
export function AiEnableDialog({ onClose }: { onClose: () => void }) {
  const { setUser } = useAuth();
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const enable = async () => {
    setBusy(true);
    setError(false);
    try {
      setUser(await privacyApi.setAi(true));
      onClose();
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t("ai.enableTitle")}
      onClose={onClose}
      footer={
        <>
          {error && <p role="alert" className="text-sm text-danger">{t("common.saveError")}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={enable} disabled={busy}>{t("ai.enable")}</Button>
            <Button variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          </div>
        </>
      }
    >
      <p>{t("ai.where")}</p>
      <ul className="list-disc space-y-1.5 pl-5">
        {["ai.sendsChat", "ai.sendsReview", "ai.sendsNot"].map((k) => <li key={k}>{t(k)}</li>)}
      </ul>
      <p>{t("ai.dontWrite")}</p>
      <p><Linked text={t("ai.more")} newTab /></p>
    </Dialog>
  );
}

/** In place of an AI feature while it is off. */
export function AiOff({ className }: { className?: string }) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [asking, setAsking] = useState(false);
  if (!user?.ai_available) return <p className={className}>{t("ai.unavailable")}</p>;
  return (
    <div className={className}>
      <p>{t("ai.off")}</p>
      <Button variant="outline" size="sm" className="mt-3" onClick={() => setAsking(true)}>{t("ai.open")}</Button>
      {asking && <AiEnableDialog onClose={() => setAsking(false)} />}
    </div>
  );
}
