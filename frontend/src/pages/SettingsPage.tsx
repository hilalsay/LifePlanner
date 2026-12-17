import { useEffect, useRef, useState } from "react";
import { Moon, Sun, Languages, Check, LogOut, User as UserIcon, Loader2, Upload, Trash2, Download } from "lucide-react";
import { accountApi, privacyApi } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CalendarImportCard } from "@/components/settings/CalendarImportCard";
import { LegalLinks } from "@/components/legal/LegalLinks";
import { AiEnableDialog } from "@/components/privacy/AiEnableDialog";
import { HealthPrivacy } from "@/components/privacy/HealthPrivacy";
import { useTheme } from "@/contexts/ThemeContext";
import { useI18n } from "@/contexts/LanguageContext";
import { usePreferences } from "@/contexts/PreferencesContext";
import { useAuth } from "@/contexts/AuthContext";
import { dateLocale } from "@/lib/dateLocale";
import { imageSrc } from "@/lib/images";
import { type Lang } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { format } from "date-fns";

function Switch({ on }: { on: boolean }) {
  return (
    <span className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", on ? "bg-primary" : "bg-muted-foreground/30")}>
      <span className={cn("absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white transition-transform", on ? "translate-x-[22px]" : "translate-x-0.5")} />
    </span>
  );
}

export function SettingsPage() {
  const { theme, toggle } = useTheme();
  const { t, lang, setLang } = useI18n();
  const { hideCompleted, setHideCompleted } = usePreferences();
  const { user, setUser, logout, updateProfile, uploadAvatar } = useAuth();

  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const hasAvatar = !!imageSrc(user?.avatar_url) && !avatarFailed;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteEmail, setDeleteEmail] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [askingAi, setAskingAi] = useState(false);
  const [aiError, setAiError] = useState(false);

  const switchAi = async () => {
    setAiError(false);
    if (!user?.ai_enabled) return setAskingAi(true);
    try {
      setUser(await privacyApi.setAi(false));
    } catch {
      setAiError(true);
    }
  };

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar_url]);

  const deleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await accountApi.deleteAccount(deleteEmail);
      localStorage.clear();
      window.location.href = "/";
    } catch {
      setDeleteError(t("settings.deleteError"));
      setDeleting(false);
    }
  };

  const dirty = displayName !== (user?.display_name ?? "");

  const saveProfile = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await updateProfile({ display_name: displayName });
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch {
      /* keep the form editable on error */
    } finally {
      setSaving(false);
    }
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    setUploading(true);
    try {
      await uploadAvatar(file);
    } catch {
      /* ignore — keep current avatar */
    } finally {
      setUploading(false);
    }
  };

  const removeAvatar = async () => {
    setUploading(true);
    try {
      await updateProfile({ avatar_url: "" });
    } catch {
      /* ignore */
    } finally {
      setUploading(false);
    }
  };

  const initial = (user?.display_name || user?.email || "?")[0]?.toUpperCase();
  const langs: { code: Lang; label: string }[] = [
    { code: "en", label: "English" },
    { code: "tr", label: "Türkçe" },
  ];

  return (
    <div className="mx-auto max-w-lg space-y-4">
      {/* Profile */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("settings.profile")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="group relative h-16 w-16 shrink-0 overflow-hidden rounded-full"
              title={t("settings.changePhoto")}
            >
              {hasAvatar ? (
                <img src={imageSrc(user!.avatar_url)} alt="" onError={() => setAvatarFailed(true)} className="h-16 w-16 rounded-full object-cover" />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/20 text-xl font-semibold text-primary">
                  {initial}
                </div>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white opacity-0 transition-opacity group-hover:opacity-100">
                {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
              </span>
            </button>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                  {uploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4" />}
                  {uploading ? t("settings.uploading") : hasAvatar ? t("settings.changePhoto") : t("settings.uploadPhoto")}
                </Button>
                {hasAvatar && !uploading && (
                  <Button variant="ghost" size="sm" onClick={removeAvatar} className="text-muted-foreground hover:text-danger">
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" /> {t("settings.removePhoto")}
                  </Button>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{t("settings.avatarHint")}</p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={onPickFile}
            />
          </div>

          <div className="rounded-md border px-3 py-2">
            <p className="truncate text-sm font-medium">{user?.email}</p>
            {user && (
              <p className="text-xs text-muted-foreground">
                {t("settings.memberSince", {
                  date: format(new Date(user.created_at), "MMM yyyy", { locale: dateLocale(lang) }),
                })}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="display-name" className="text-sm font-medium">{t("auth.displayName")}</label>
            <input
              id="display-name"
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t("auth.yourName")}
              className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />
            <p className="text-xs text-muted-foreground">{t("settings.displayNameHint")}</p>
          </div>

          <div className="flex items-center gap-3">
            <Button onClick={saveProfile} disabled={!dirty || saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {t("settings.saveProfile")}
            </Button>
            {saved && <span className="text-xs text-success">{t("settings.profileSaved")}</span>}
          </div>
        </CardContent>
      </Card>

      {/* Preferences */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("settings.preferences")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Language */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Languages className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">{t("settings.language")}</span>
            </div>
            <div className="flex gap-1 rounded-md border p-0.5">
              {langs.map((l) => (
                <button
                  key={l.code}
                  onClick={() => setLang(l.code)}
                  className={cn(
                    "rounded px-2.5 py-1 text-xs font-medium transition-colors",
                    lang === l.code ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>

          {/* Theme */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {theme === "dark" ? <Moon className="h-4 w-4 text-muted-foreground" /> : <Sun className="h-4 w-4 text-muted-foreground" />}
              <span className="text-sm font-medium">{t("settings.theme")}</span>
            </div>
            <div role="radiogroup" aria-label={t("settings.theme")} className="flex gap-1 rounded-md border p-0.5">
              {(["light", "dark"] as const).map((mode) => (
                <button
                  key={mode}
                  role="radio"
                  aria-checked={theme === mode}
                  onClick={() => { if (theme !== mode) toggle(); }}
                  className={cn(
                    "flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors",
                    theme === mode ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {mode === "light" ? <Sun className="h-3.5 w-3.5" aria-hidden /> : <Moon className="h-3.5 w-3.5" aria-hidden />}
                  {t(mode === "light" ? "settings.themeLight" : "settings.themeDark")}
                </button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <CalendarImportCard />

      {/* Assistant */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("settings.ai")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {user?.ai_available || user?.ai_enabled ? (
            <div className="space-y-2">
              <button type="button" role="switch" aria-checked={!!user.ai_enabled} onClick={switchAi} className="flex w-full items-center justify-between gap-3 text-left">
                <div className="min-w-0">
                  <p className="text-sm font-medium">{t("ai.switch")}</p>
                  <p className="text-xs text-muted-foreground">{t("ai.switchHint")}</p>
                </div>
                <Switch on={!!user.ai_enabled} />
              </button>
              {aiError && <p role="alert" className="text-xs text-danger">{t("common.saveError")}</p>}
              {askingAi && <AiEnableDialog onClose={() => setAskingAi(false)} />}
            </div>
          ) : <p className="text-sm text-muted-foreground">{t("ai.unavailable")}</p>}
          <button
            type="button"
            role="switch"
            aria-checked={hideCompleted}
            onClick={() => setHideCompleted(!hideCompleted)}
            className="flex w-full items-center justify-between gap-3 text-left"
          >
            <div className="min-w-0">
              <p className="text-sm font-medium">{t("settings.hideCompleted")}</p>
              <p className="text-xs text-muted-foreground">{t("settings.hideCompletedHint")}</p>
            </div>
            <Switch on={hideCompleted} />
          </button>
        </CardContent>
      </Card>

      {/* Mood and health */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("settings.health")}</CardTitle>
        </CardHeader>
        <CardContent><HealthPrivacy /></CardContent>
      </Card>

      {/* Account */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("settings.account")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <UserIcon className="h-4 w-4" />
            {t("settings.signedInWith", { provider: user?.provider === "email" ? t("settings.providerEmail") : "Google" })}
          </div>
          {user?.provider === "email" && <p className="rounded-lg bg-warning-soft p-3 text-sm text-warning">{t("auth.emailEnded", { email: user.email })}</p>}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut className="mr-2 h-4 w-4" /> {t("nav.signOut")}
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={accountApi.exportUrl} download>
                <Download className="mr-2 h-4 w-4" aria-hidden /> {t("settings.exportData")}
              </a>
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("settings.exportHint")}</p>

          <div className="border-t pt-3">
            {!confirmDelete ? (
              <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft hover:text-danger" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="mr-2 h-4 w-4" aria-hidden /> {t("settings.deleteAccount")}
              </Button>
            ) : (
              <div className="space-y-2 rounded-lg border border-danger/40 bg-danger-soft/40 p-3">
                <p className="text-sm font-medium text-danger">{t("settings.deleteAccount")}</p>
                <p className="text-xs text-muted-foreground">{t("settings.deleteWarning")}</p>
                <label className="block space-y-1 text-xs">
                  <span>{t("settings.deleteConfirmLabel", { email: user?.email ?? "" })}</span>
                  <input
                    type="email"
                    value={deleteEmail}
                    onChange={(e) => setDeleteEmail(e.target.value)}
                    autoComplete="off"
                    className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
                  />
                </label>
                {deleteError && <p role="alert" className="text-xs text-danger">{deleteError}</p>}
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={deleting || deleteEmail.trim().toLowerCase() !== (user?.email ?? "").toLowerCase()}
                    onClick={deleteAccount}
                  >
                    {deleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />}
                    {t("settings.deleteForever")}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => { setConfirmDelete(false); setDeleteEmail(""); }}>
                    {t("common.cancel")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* About */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("settings.about")}</CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-muted-foreground space-y-1">
          <p>Life Planner v0.1.0</p>
          <LegalLinks />
        </CardContent>
      </Card>
    </div>
  );
}
