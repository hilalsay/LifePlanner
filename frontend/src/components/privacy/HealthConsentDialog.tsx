import { useState } from "react";
import { Button } from "@/components/ui/button";
import { LegalBlocks } from "@/components/legal/LegalBlocks";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";
import { privacyApi } from "@/lib/api";
import { legalEn } from "@/lib/legal/en";
import { CONSENT_VERSION } from "@/lib/legal/meta";
import { legalTr } from "@/lib/legal/tr";
import { Dialog, Tick } from "./Dialog";

/** The explicit consent for mood and health records. Saying no is one tap, like saying yes. */
export function HealthConsentDialog({ onClose, onRefuse }: { onClose: () => void; onRefuse?: () => void }) {
  const { setUser } = useAuth();
  const { t, lang } = useI18n();
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const doc = (lang === "tr" ? legalTr : legalEn).consent;

  const give = async () => {
    setBusy(true);
    setError(false);
    try {
      const user = await privacyApi.giveHealthConsent(CONSENT_VERSION, lang);
      localStorage.removeItem("pref.hideHealth");
      setUser(user);
      onClose();
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={doc.title}
      onClose={onClose}
      footer={
        <>
          <Tick checked={agreed} onChange={setAgreed}>{t("health.agree")}</Tick>
          {error && <p role="alert" className="text-sm text-danger">{t("common.saveError")}</p>}
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={() => { onRefuse?.(); onClose(); }}>{t("health.refuse")}</Button>
            <Button variant="outline" onClick={give} disabled={!agreed || busy}>{t("health.give")}</Button>
          </div>
        </>
      }
    >
      <p>{doc.lead}</p>
      {doc.sections.map((s) => (
        <section key={s.h} className="space-y-1.5">
          <h3 className="font-semibold">{s.h}</h3>
          <LegalBlocks body={s.body} newTab />
        </section>
      ))}
    </Dialog>
  );
}
