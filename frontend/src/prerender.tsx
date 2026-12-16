// Build-time only: renders the public landing page to HTML so the first response already
// contains its headings, text and links (see scripts/prerender.mjs). Not part of the app bundle.
import type { ContextType } from "react";
import { renderToString } from "react-dom/server";
import { StaticRouter } from "react-router-dom";
import { AuthContext } from "@/contexts/AuthContext";
import { LandingPage } from "@/pages/LandingPage";

const signedOut = async () => {};
const auth: ContextType<typeof AuthContext> = {
  user: null,
  isLoading: false,
  login: signedOut,
  register: signedOut,
  verifyEmail: signedOut,
  resendVerification: signedOut,
  logout: signedOut,
  updateProfile: signedOut,
  uploadAvatar: signedOut,
};

export function render(): string {
  return renderToString(
    <AuthContext.Provider value={auth}>
      <StaticRouter location="/">
        <LandingPage />
      </StaticRouter>
    </AuthContext.Provider>,
  );
}
