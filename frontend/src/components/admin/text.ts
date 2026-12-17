import { format, formatDistanceToNowStrict, parseISO } from "date-fns";
import { useI18n } from "@/contexts/LanguageContext";
import { dateLocale } from "@/lib/dateLocale";

/**
 * Texts of the admin page as [English, Turkish]. Kept out of lib/i18n.ts so that
 * only admins download them.
 */
export const ADMIN_TEXT = {
  // Features, keyed by what the backend reports
  "feature.app_open": ["App opens", "Uygulama açılışı"],
  "feature.tasks": ["Daily tasks", "Günlük görevler"],
  "feature.weekly": ["Weekly priorities", "Haftalık öncelikler"],
  "feature.monthly": ["Monthly focus", "Aylık odak"],
  "feature.yearly_goals": ["Yearly goals", "Yıllık hedefler"],
  "feature.life_areas": ["Life areas", "Yaşam alanları"],
  "feature.notes": ["Notes", "Notlar"],
  "feature.planning_other": ["Planning (other)", "Planlama (diğer)"],
  "feature.habits": ["Habits", "Alışkanlıklar"],
  "feature.habit_checkins": ["Habit check-ins", "Alışkanlık işaretleme"],
  "feature.mood": ["Mood", "Ruh hali"],
  "feature.health": ["Health", "Sağlık"],
  "feature.reading": ["Reading", "Okuma"],
  "feature.ai_chat": ["AI chat", "AI sohbet"],
  "feature.ai_conversations": ["AI conversations", "AI sohbetleri"],
  "feature.ai_messages": ["AI messages sent", "Gönderilen AI mesajı"],
  "feature.ai_review": ["AI weekly review", "AI haftalık değerlendirme"],
  "feature.ai_reviews": ["AI weekly reviews", "AI haftalık değerlendirmeler"],
  "feature.quick_add": ["Quick add (AI parse)", "Hızlı ekleme (AI)"],
  "feature.motivational": ["Motivational banner", "Motivasyon mesajı"],

  // Shared
  sections: ["Admin sections", "Yönetim bölümleri"],
  tabUsage: ["Usage", "Kullanım"],
  tabSecurity: ["Security", "Güvenlik"],
  adminsOnly: ["Admins only", "Yalnızca yöneticiler"],
  adminsOnlyHint: ["This page is only available to admin accounts.", "Bu sayfayı yalnızca yönetici hesapları görebilir."],
  timeRange: ["Time range", "Zaman aralığı"],
  nDays: ["{n} days", "{n} gün"],
  nHours: ["{n} hours", "{n} saat"],
  nDaysShort: ["{n}d", "{n} gün"],
  retry: ["Retry", "Tekrar dene"],
  signups: ["Sign-ups", "Kayıtlar"],
  peak: ["Peak", "En yüksek"],
  hoverColumn: ["hover a column", "ayrıntı için sütunun üstüne gel"],
  chartLabel: ["{unit}: {n} columns, total {total}, peak {max}", "{unit}: {n} sütun, toplam {total}, en yüksek {max}"],

  // Usage: user detail
  confirmDisable: [
    "Disable {email}? They will be signed out within 15 minutes and can't sign in again until re-enabled.",
    "{email} hesabı kapatılsın mı? 15 dakika içinde oturumu kapanır ve hesap yeniden açılana kadar giriş yapamaz.",
  ],
  account: ["Account:", "Hesap:"],
  accountActive: ["active", "açık"],
  accountDisabled: ["disabled", "kapalı"],
  emailLabel: ["Email:", "E-posta:"],
  emailConfirmed: ["confirmed", "onaylı"],
  emailNotConfirmed: ["not confirmed", "onaysız"],
  disable: ["Disable account", "Hesabı kapat"],
  enable: ["Re-enable account", "Hesabı yeniden aç"],
  created: ["What they've created (all time)", "Oluşturdukları (tüm zamanlar)"],
  nothingYet: ["Nothing yet.", "Henüz bir şey yok."],
  createdHint: ["(+n) = created in the last {n} days.", "(+n) = son {n} günde oluşturulan."],
  dailyActivity: ["Daily activity (last {n} days)", "Günlük etkinlik (son {n} gün)"],
  requests: ["requests", "istek"],
  featuresUsed: ["Features used (last {n} days)", "Kullanılan özellikler (son {n} gün)"],
  noActivityPeriod: ["No tracked activity in this period.", "Bu dönemde kayıtlı etkinlik yok."],
  feature: ["Feature", "Özellik"],
  days: ["Days", "Gün"],
  actions: ["Actions", "İşlem"],
  views: ["Views", "Görüntüleme"],

  // Usage: page
  usageIntro: [
    "Usage across all accounts. Counts only, no user content is shown.",
    "Tüm hesapların kullanımı. Yalnızca sayılar var, kullanıcıların yazdıkları gösterilmez.",
  ],
  totalUsers: ["Total users", "Toplam kullanıcı"],
  newUsers: ["New ({n}d)", "Yeni ({n} gün)"],
  activeToday: ["Active today", "Bugün aktif"],
  last24h: ["last 24 hours", "son 24 saat"],
  active7: ["Active 7d", "7 günde aktif"],
  active30: ["Active 30d", "30 günde aktif"],
  neverUsed: ["Never used", "Hiç kullanmayan"],
  neverUsedHint: ["signed up, created nothing", "kaydoldu, bir şey oluşturmadı"],
  trackingSince: [
    "Detailed activity tracking started on {date}. Daily active users and feature usage fill in from then on; \"created\" counts and last-active dates already include all history.",
    "Ayrıntılı etkinlik takibi {date} tarihinde başladı. Günlük aktif kullanıcılar ve özellik kullanımı o günden itibaren dolar; oluşturma sayıları ve son etkinlik tarihleri tüm geçmişi kapsar.",
  ],
  trackingNew: [
    "Detailed activity tracking has just been switched on. Daily active users and feature usage fill in from now on; \"created\" counts and last-active dates already include all history.",
    "Ayrıntılı etkinlik takibi yeni açıldı. Günlük aktif kullanıcılar ve özellik kullanımı bundan sonra dolar; oluşturma sayıları ve son etkinlik tarihleri tüm geçmişi kapsar.",
  ],
  dau: ["Daily active users", "Günlük aktif kullanıcı"],
  activeUsersUnit: ["active users", "aktif kullanıcı"],
  signupsUnit: ["sign-ups", "kayıt"],
  adoption: ["Feature adoption", "Özellikleri deneyenler"],
  adoptionHint: [
    "Users who have ever created something with each feature (all history).",
    "Her özellikle en az bir şey oluşturmuş kullanıcılar (tüm geçmiş).",
  ],
  usersBar: ["Users, as a bar", "Kullanıcı, çubuk olarak"],
  users: ["Users", "Kullanıcı"],
  recentUsersTitle: ["Users who created something in the last {n} days", "Son {n} günde bir şey oluşturan kullanıcılar"],
  items: ["Items", "Kayıt"],
  featureUsage: ["Feature usage (last {n} days)", "Özellik kullanımı (son {n} gün)"],
  featureUsageHint: [
    "From activity tracking: how many people used each screen, and how often they changed something.",
    "Etkinlik takibinden: her ekranı kaç kişi kullandı ve kaç kez değişiklik yaptı.",
  ],
  noActivityYet: ["No tracked activity yet. This fills in as people use the app.", "Henüz kayıtlı etkinlik yok. Uygulama kullanıldıkça burası dolar."],
  usersHeading: ["Users", "Kullanıcılar"],
  nOfTotal: ["({n} of {total})", "({n} / {total})"],
  hideEmpty: ["Hide accounts with no activity", "Etkinliği olmayan hesapları gizle"],
  searchPlaceholder: ["Search email or name", "E-posta ya da ad ara"],
  searchUsers: ["Search users", "Kullanıcı ara"],
  noUsersMatch: ["No users match", "Eşleşen kullanıcı yok"],
  user: ["User", "Kullanıcı"],
  joined: ["Joined", "Kayıt tarihi"],
  lastActive: ["Last active", "Son etkinlik"],
  activeDays: ["Active days", "Aktif gün"],
  mostUsed: ["Most used", "En çok kullandığı"],
  badgeAdmin: ["admin", "yönetici"],
  badgeDisabled: ["disabled", "kapalı"],
  badgeUnconfirmed: ["unconfirmed", "onaysız"],

  // Security
  "kind.probe": ["Attack probe", "Saldırı denemesi"],
  "kind.origin_blocked": ["Cross-site request blocked", "Başka siteden gelen istek engellendi"],
  "kind.admin_denied": ["Admin access denied", "Yönetici erişimi reddedildi"],
  "kind.account_locked": ["Account locked (password guessing)", "Hesap kilitlendi (parola tahmini)"],
  "kind.takeover_blocked": ["Account takeover blocked", "Hesap ele geçirme engellendi"],
  "kind.login_failed": ["Failed login", "Başarısız giriş"],
  "kind.rate_limited": ["Rate limited", "İstek sınırı aşıldı"],
  "kind.body_too_large": ["Oversized request", "Çok büyük istek"],
  "kind.unknown_route": ["Unknown API path", "Bilinmeyen API adresi"],
  "kind.login_unverified": ["Login before email confirmed", "E-posta onaylanmadan giriş"],
  "kind.signup": ["Sign-up", "Kayıt"],
  "kind.email_verified": ["Email confirmed", "E-posta onaylandı"],
  "kind.admin_action": ["Admin action", "Yönetici işlemi"],
  "sev.high": ["High", "Yüksek"],
  "sev.warn": ["Warning", "Uyarı"],
  "sev.info": ["Info", "Bilgi"],
  securityIntro: [
    "Suspicious requests seen by the backend. Request metadata only (IP, path, user agent, the email typed); never passwords or content. Kept 90 days.",
    "Sunucunun gördüğü şüpheli istekler. Yalnızca istek bilgileri tutulur (IP, adres, tarayıcı bilgisi, yazılan e-posta); parola ve içerik tutulmaz. 90 gün saklanır.",
  ],
  refresh: ["Refresh", "Yenile"],
  highSeverity: ["High severity", "Yüksek önem"],
  highSeverityHint: ["probes, blocked, lockouts", "saldırı, engelleme, kilitleme"],
  probes: ["Attack probes", "Saldırı denemeleri"],
  probesHint: [".env, ../, scanners", ".env, ../, tarayıcı botlar"],
  failedLogins: ["Failed logins", "Başarısız girişler"],
  lockouts: ["{n} lockouts", "{n} kilitleme"],
  rateLimited: ["Rate limited", "İstek sınırı"],
  nConfirmed: ["{n} confirmed", "{n} onaylı"],
  suspiciousIps: ["Suspicious IPs", "Şüpheli IP"],
  burstTitle: ["Several sign-ups from one IP", "Tek IP'den birden fazla kayıt"],
  burstBody: ["created {n} accounts between {from} and {to}:", "{from} ile {to} arasında {n} hesap açtı:"],
  highEvents: ["High-severity events", "Yüksek önemli olaylar"],
  highEventsUnit: ["high-severity events", "yüksek önemli olay"],
  warnings: ["Warnings", "Uyarılar"],
  warningsUnit: ["warnings", "uyarı"],
  topIps: ["Most suspicious IPs", "En şüpheli IP'ler"],
  topIpsHint: ["Click an IP to see only its events below.", "Aşağıda yalnızca onun olaylarını görmek için bir IP'ye tıkla."],
  nothingSuspicious: ["Nothing suspicious in this period", "Bu dönemde şüpheli bir şey yok"],
  events: ["Events", "Olay"],
  high: ["High", "Yüksek"],
  whatItDid: ["What it did", "Ne yaptı"],
  emailsTried: ["Emails tried", "Denenen e-postalar"],
  lastSeen: ["Last seen", "Son görülme"],
  eventLog: ["Event log", "Olay kaydı"],
  clearIp: ["Clear IP filter", "IP filtresini kaldır"],
  filterSeverity: ["Filter by severity", "Öneme göre filtrele"],
  allSeverities: ["All severities", "Tüm önem düzeyleri"],
  filterKind: ["Filter by event type", "Olay türüne göre filtrele"],
  allKinds: ["All event types", "Tüm olay türleri"],
  clearFilters: ["Clear filters", "Filtreleri temizle"],
  noEvents: ["No events match", "Eşleşen olay yok"],
  time: ["Time (local)", "Saat (yerel)"],
  event: ["Event", "Olay"],
  request: ["Request", "İstek"],
  emailDetail: ["Email / detail", "E-posta / ayrıntı"],
  noUserAgent: ["no user agent", "tarayıcı bilgisi yok"],
} as const satisfies Record<string, readonly [en: string, tr: string]>;

export type AdminKey = keyof typeof ADMIN_TEXT;

export function useAdminText() {
  const { lang } = useI18n();
  const locale = dateLocale(lang);
  const tr = lang === "tr";

  const at = (key: AdminKey, vars: Record<string, string | number> = {}) =>
    ADMIN_TEXT[key][tr ? 1 : 0].replace(/\{(\w+)\}/g, (all, name) => String(vars[name] ?? all));
  /** Text for a key sent by the backend; an unknown one is shown as it is. */
  const named = (group: "feature" | "kind" | "sev", key: string) =>
    `${group}.${key}` in ADMIN_TEXT ? at(`${group}.${key}` as AdminKey) : key;

  const date = (iso: string, suffix = "") => format(parseISO(iso), (tr ? "d MMM" : "MMM d") + suffix, { locale });
  return {
    at,
    named,
    day: (iso: string) => date(iso),
    dayYear: (iso: string) => date(iso, tr ? " yyyy" : ", yyyy"),
    dayHour: (iso: string) => date(iso, " HH:00"),
    dayMinute: (iso: string) => date(iso, " HH:mm"),
    daySecond: (iso: string) => date(iso, " HH:mm:ss"),
    ago: (iso: string | null) => (iso ? formatDistanceToNowStrict(parseISO(iso), { addSuffix: true, locale }) : "—"),
  };
}
