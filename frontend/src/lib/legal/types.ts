/** A legal page as plain data, shown by pages/LegalPage.tsx as text only (links are written [text](address)). */
export type Block = string | { list: string[] } | { head: string[]; rows: string[][] };
export interface LegalDoc { title: string; lead: string; sections: { h: string; body: Block[] }[] }
export type LegalId = "notice" | "consent" | "cookies" | "terms" | "help";
export type LegalTexts = Record<LegalId, LegalDoc>;

export const LEGAL_PATHS: Record<LegalId, string> = {
  notice: "/aydinlatma",
  consent: "/acik-riza",
  cookies: "/cerezler",
  terms: "/kullanim-kosullari",
  help: "/yardim",
};
export const LEGAL_IDS = Object.keys(LEGAL_PATHS) as LegalId[];
