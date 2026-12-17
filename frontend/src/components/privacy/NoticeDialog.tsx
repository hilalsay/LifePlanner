import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Linked } from "@/components/legal/Linked";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/contexts/LanguageContext";
import { privacyApi } from "@/lib/api";
import { NOTICE_VERSION } from "@/lib/legal/meta";
import { Dialog, Tick } from "./Dialog";

/** Shown once after signing in, to new and existing users alike, until this version was read. */
export function NoticeDialog() {
  const { user, setUser, logout } = useAuth();
  const { t, lang } = useI18n();
  const [read, setRead] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  if (!user || user.notice_seen) return null;

  const done = async () => {
    setBusy(true);
    setError(false);
    try {
      setUser(await privacyApi.noticeSeen(NOTICE_VERSION, lang));
    } catch {
      setError(true);
      setBusy(false);
    }
  };

  return (
    <Dialog
      title={t("notice.title")}
      onClose={() => {}}
      footer={
        <>
          <Tick checked={read} onChange={setRead}><Linked text={t("notice.read")} newTab /></Tick>
          {error && <p role="alert" className="text-sm text-danger">{t("common.saveError")}</p>}
          <div className="flex flex-wrap gap-2">
            <Button onClick={done} disabled={!read || busy}>{t("notice.continue")}</Button>
            <Button variant="ghost" onClick={logout}>{t("nav.signOut")}</Button>
          </div>
        </>
      }
    >
      <p>{t("notice.intro")}</p>
      <ul className="list-disc space-y-1.5 pl-5">
        {["notice.point1", "notice.point2", "notice.point3"].map((k) => <li key={k}>{t(k)}</li>)}
      </ul>
      {user.provider === "email" && <p className="rounded-lg bg-warning-soft p-3 text-warning">{t("auth.emailEnded", { email: user.email })}</p>}
    </Dialog>
  );
}
