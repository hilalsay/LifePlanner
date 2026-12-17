/**
 * The one place for what the legal texts need to know. backend/app/services/privacy.py holds the same two versions.
 * Raise NOTICE_VERSION when the notice changes in meaning: everyone is then shown it once more.
 * Raise CONSENT_VERSION when the health consent changes: earlier consents stop counting and are asked again.
 */
export const NOTICE_VERSION = "1.0";
export const CONSENT_VERSION = "1.0";
export const LEGAL_UPDATED = "2026-12-17";
/** Who runs Life Planner. Empty: the texts say "the person who runs Life Planner" and point to CONTACT_URL. */
export const CONTROLLER = { name: "", email: "" };
export const CONTACT_URL = "https://github.com/hilalsay/LifePlanner/issues";
