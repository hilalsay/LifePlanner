import { CONTACT_URL, CONTROLLER } from "./meta";
import type { LegalTexts } from "./types";

const who = CONTROLLER.name ? `Data controller: ${CONTROLLER.name}.` : "The data controller is the person who runs Life Planner as a personal project.";
const contact = CONTROLLER.email
  ? `Send your request to [${CONTROLLER.email}](mailto:${CONTROLLER.email}).`
  : `You can reach the person who runs Life Planner through the [issues page on GitHub](${CONTACT_URL}). That page is public: don't write your name, e-mail or any other personal detail there; “I want to make a KVKK request” is enough. A private way to confirm who you are and to answer you is agreed there.`;
const support = CONTROLLER.email
  ? `Write to [${CONTROLLER.email}](mailto:${CONTROLLER.email}).`
  : `Report it on the [issues page on GitHub](${CONTACT_URL}). The page is public; don't write personal details there.`;

const CONTRACT = "Making and performing a contract (KVKK Art. 5/2-c)";
const INTEREST = "Legitimate interest (KVKK Art. 5/2-f)";
const UNTIL_ACCOUNT = "Until you delete your account";
const UNTIL_DELETED = "Until you delete it or your account. What you delete is removed for good after 30 days";
const AI_WHERE = "an open language model (Ollama) running on a separate computer connected to Life Planner";

export const legalEn: LegalTexts = {
  notice: {
    title: "Privacy Notice (KVKK)",
    lead: "Under Article 10 of the Turkish Personal Data Protection Law no. 6698 (KVKK), this text explains which data is processed when you use Life Planner, and why.",
    sections: [
      { h: "Data controller and contact", body: [who, contact] },
      { h: "Which data, what for, how long", body: [
        { head: ["Data", "Purpose", "Legal basis", "Kept for"], rows: [
          ["Account: your e-mail address, display name, Google ID number, profile photo, sign-up date and settings. For accounts once opened with e-mail and password, an irreversible hash of the password", "To open your account and recognise you", CONTRACT, `${UNTIL_ACCOUNT}. An old password hash is no longer used and is deleted at your first Google sign-in`],
          ["Your plan: goals, focuses, priorities, tasks, notes, habits, the title and time of events you import from a calendar, books and your notes on them", "To save your plan and show it to you", CONTRACT, UNTIL_DELETED],
          ["AIzen: the messages you write, the answers you get and your weekly reviews", "To run the AI features if you switched them on, and to show your history", CONTRACT, UNTIL_DELETED],
          ["Your mood and health records: mood, energy, sleep, water, exercise, weight, steps, and notes and tags written with them", "So that you can keep your own records", "Explicit consent (KVKK Art. 6/3-a)", "Until you withdraw your consent or delete your account"],
          ["Usage counters: which feature you used how many times on which day, and when you were last seen. The mood and health section is not counted", "To run and improve the service", INTEREST, UNTIL_ACCOUNT],
          ["Security records: for suspicious or blocked requests, account creation, account deletion and administrator actions, the IP address, time, requested address and browser details, and the account number if there is one. Older records may also hold an e-mail address", "To prevent attacks and abuse", INTEREST, "90 days; an expired record is deleted within a day"],
          ["Server access log: your IP address, time of the request, requested address (including the words you type in book search) and browser details. Not linked to your account", "Security and finding faults", INTEREST, "At most 15 days"],
          ["The record that you read this notice and of your health consent: version and language of the text, action and time", "To be able to show that you were informed and what you consented to", INTEREST, UNTIL_ACCOUNT],
          ["Backups: a copy of the database made before updates", "To bring your data back after a failure", INTEREST, "A copy older than 30 days is deleted at the next update"],
        ] },
        "Outside the mood and health section, you are not asked for data on health, religion, political opinion or any other special category listed in KVKK Art. 6. Don't write such details, or other people's private details, in your tasks, notes or chats.",
      ] },
      { h: "How the data is collected", body: ["Entirely by automatic means: from the forms on the site, from Google sign-in and from server records. Your calendar file is not sent to the server; it is read in your browser and only the events you pick are saved."] },
      { h: "Who receives it, and why", body: [
        { head: ["Recipient", "Purpose", "Data sent", "Country"], rows: [
          ["Keyubu (server provider)", "To host the server that runs the site and the database", "All data in the table above that is kept on the server", "Türkiye"],
          ["Google LLC (Google sign-in)", "To confirm who you are", "Google's sign-in page opens; Google sees your IP address and that you are signing in to Life Planner. Life Planner receives your e-mail, name, the address of your profile photo and your Google ID number", "USA"],
          ["Google LLC (Google Books and profile photo)", "To search for books and to show cover pictures and your Google profile photo", "Only the words you search for and the address of the picture; our server makes the request, so your IP address is not sent", "USA"],
        ] },
        `The AI features are off at first. If you switch them on, the details listed below are sent to ${AI_WHERE}; they are not sent to an AI company.`,
        "Your data is not sold or used for advertising. Lawful requests from competent authorities are the exception.",
      ] },
      { h: "What the AI receives", body: [
        "Only if you switched it on, and only when you use the feature:",
        { list: [
          "AIzen chat: your messages in that chat, the items you attach, this month's focuses, this week's priorities, your habits and today's tasks.",
          "Weekly review: your first name, this week's tasks and their state, your weekly priorities, your habits and how often you did them.",
          "Motivational line: nothing about you.",
        ] },
        "Your mood and health records are not sent to the AI. Neither is your e-mail address.",
      ] },
      { h: "Who can see it", body: [{ list: [
        "In the app, only you see your plan, notes, chats and health records.",
        "In the admin panel, the administrator can see your e-mail address, name, sign-up and last-seen times, how many items you have per feature, and the security records. What you write and your mood and health records are not shown there.",
        "The people who run the server can technically reach the database for maintenance.",
      ] }] },
      { h: "Downloading and deleting your data", body: [{ list: [
        "To download: Settings → Account → Download my data.",
        "To delete: Settings → Account → Delete account. Your account and everything in it is deleted from the server at once.",
        "Your e-mail, name and account number are removed from the security records at once; the remaining IP address and request details are deleted within 90 days.",
        "The copy in a backup is deleted at the first update after it is 30 days old.",
      ] }] },
      { h: "Your rights (KVKK Art. 11)", body: [
        "By applying to the data controller you can ask:",
        { list: [
          "Whether your personal data is processed",
          "For information about it, if it is",
          "What it is processed for and whether it is used accordingly",
          "Which third parties it is transferred to, in Türkiye or abroad",
          "To have it corrected if it is incomplete or wrong",
          "To have it erased or destroyed under the conditions in KVKK Art. 7",
          "To have corrections, erasure and destruction reported to the third parties it was transferred to",
          "To object to a result against you that comes only from automatic analysis",
          "To be compensated if you suffer damage from unlawful processing",
        ] },
        contact,
        "Your request is answered within 30 days at the latest. If you are not satisfied with the answer, you can complain to the Turkish Personal Data Protection Board.",
      ] },
      { h: "Changes", body: ["When this text changes, its version number and date are updated. After an important change you are told once when you sign in."] },
    ],
  },

  consent: {
    title: "Explicit Consent for Health Data",
    lead: "The mood and health section is optional. These records are a special category of personal data, so they are kept only with your explicit consent (KVKK Art. 6/3-a).",
    sections: [
      { h: "What you consent to", body: [
        "That Life Planner saves your mood, energy, sleep, water, exercise, weight and steps, and the notes and tags written with them, in order to show you your own records.",
        "These records are kept on a server in Türkiye hosted by Keyubu. They are not sent to the AI, not shown in the admin panel and not shared with anybody else.",
      ] },
      { h: "If you don't consent", body: ["Only this section stays closed. You can use the rest of Life Planner in full."] },
      { h: "Withdrawing your consent", body: ["You can withdraw it at any time under Settings → Mood and health records. New records then stop and all your records in this section are deleted. Withdrawing does not make the processing up to then unlawful."] },
      { h: "Details", body: ["For the data controller, how long data is kept and your rights: [Privacy Notice](/aydinlatma)."] },
    ],
  },

  cookies: {
    title: "Cookies and Local Storage",
    lead: "Life Planner has no advertising, tracking or analytics cookies. The ones below are needed only to sign you in and remember your preferences, which is why you don't see a cookie consent window.",
    sections: [
      { h: "Cookies", body: [{ head: ["Name", "Purpose", "Kept for"], rows: [
        ["access_token", "Keeps you signed in", "15 minutes; renewed while you use the app"],
        ["refresh_token", "Renews your session", "7 days or until you sign out"],
        ["session", "Confirms that a Google sign-in returns to the browser that started it", "10 minutes; deleted when the sign-in ends"],
      ] }] },
      { h: "Local storage in your browser", body: [{ head: ["Name", "Purpose", "Kept for"], rows: [
        ["lang", "The language you chose", "Until you clear your browser data"],
        ["theme", "The appearance you chose (light, dark)", "Until you clear your browser data"],
        ["pref.hideCompleted", "Whether the assistant hides completed tasks", "Until you clear your browser data"],
        ["pref.hideHealth", "Remembers that you don't want the mood and health card", "Until you clear your browser data or open the section"],
        ["lp-task-order-(date)", "The order you gave a day's tasks (task numbers only)", "Until you clear your browser data"],
        ["lp-rollover-dismissed-(date)", "Remembers that you closed the “move unfinished tasks” suggestion that day", "Until you clear your browser data"],
        ["page-reload (session storage)", "Stops the page from reloading over and over after an update", "Until you close the tab"],
        ["App cache", "Keeps the site's files so that it opens fast. Holds none of your personal data", "Until a new version arrives or you clear your browser data"],
      ] }, "When you delete your account, the local storage in this browser is cleared too."] },
      { h: "Other sites", body: ["Life Planner's pages don't connect your browser to any other site: the fonts are part of the site, and our server fetches book covers and your Google profile photo. The one exception is Google sign-in: when you press the button, Google's own page opens and [Google's privacy policy](https://policies.google.com/privacy?hl=en) applies there."] },
      { h: "Deleting them", body: ["You can delete cookies and local storage with your browser's “clear site data” option. The data in your account is not affected. For details: [Privacy Notice](/aydinlatma)."] },
    ],
  },

  terms: {
    title: "Terms of Use",
    lead: "Life Planner is a free, open-source personal project for planning your goals and your days.",
    sections: [
      { h: "Your account", body: [{ list: [
        "You sign in to Life Planner with your Google account. Keeping that account safe is your responsibility.",
        "You can delete your account at any time under Settings → Account.",
        "Accounts that try to break the service or harm others can be closed.",
      ] }] },
      { h: "What you write", body: [{ list: [
        "What you write is yours. Life Planner processes it only to provide the service to you.",
        "Don't write passwords, identity details or other people's private details.",
        "Only upload a photo you have the right to use.",
      ] }] },
      { h: "AI", body: ["AIzen's answers are written by AI and can be wrong. Don't rely on them for medical, legal or financial decisions."] },
      { h: "Health records", body: ["The mood and health section is only for keeping your own notes. Life Planner is not a medical product; it gives no diagnosis or advice."] },
      { h: "Availability", body: ["Life Planner doesn't promise uninterrupted service; features can change and the service can stop. Keep a copy of important data with Settings → Account → Download my data. This clause does not limit your rights under the law."] },
      { h: "Contact", body: [support, "Your personal data is covered by the [Privacy Notice](/aydinlatma)."] },
    ],
  },

  help: {
    title: "Help and FAQ",
    lead: "Common questions about your data, your account and AIzen.",
    sections: [
      { h: "Which of my data do you keep?", body: ["Your account details (e-mail, name, profile photo), the plan you write, your AIzen chats if you switched it on, your mood and health records if you consented, usage counters and security records. The full list, with purposes and periods, is in the [Privacy Notice](/aydinlatma)."] },
      { h: "How do I download my data?", body: ["Settings → Account → Download my data. You get a JSON file with everything in your account: your plan, chats, health records, the profile photo you uploaded, your consent records, usage counters and the security records linked to your account. Items you deleted in the last 30 days are not in the file."] },
      { h: "How do I delete my account, and what is left?", body: [
        "Settings → Account → Delete account. You type your e-mail address to confirm; deletion is immediate and can't be undone.",
        "What is left: IP address and request details in the security records, without your e-mail, name or account number (at most 90 days), the server access log (at most 15 days) and the backup copy (deleted at the first update after it is 30 days old).",
      ] },
      { h: "What does AIzen see, and how do I switch it off?", body: [
        "The AI features are off at first; nothing is sent until you switch them on. If you do, AIzen sees your messages in that chat, the items you attach, this month's focuses, this week's priorities, your habits and today's tasks. The weekly review also uses your first name and this week's tasks. Your mood and health records are not sent.",
        `The details go to ${AI_WHERE}, not to an AI company.`,
        "To switch it off: Settings → AI features. Your old chats stay until you delete them.",
      ] },
      { h: "How do I withdraw my consent for health records?", body: ["Settings → Mood and health records → Withdraw my consent. Once you confirm, new records stop and all your records in this section are deleted. Download your data first if you want a copy."] },
      { h: "What do you get when I sign in with Google?", body: ["Your e-mail address, name, the address of your profile photo and your Google ID number. We can't see your Google password, e-mails, calendar or contacts."] },
      { h: "The confirmation e-mail didn't arrive", body: ["Confirmation e-mails are no longer sent. Sign-up with e-mail and password has ended; you sign in with Google only."] },
      { h: "I forgot my password", body: [
        "Life Planner no longer has passwords. If you once opened an account with e-mail and password, sign in with the Google account that has the same e-mail address; your data is still there.",
        `If you have no Google account with that address, let us know. ${support}`,
      ] },
      { h: "I want to report a problem or make a KVKK request", body: [support, contact, "KVKK requests are answered within 30 days at the latest."] },
    ],
  },
};
