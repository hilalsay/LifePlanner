// After `vite build` and `vite build --ssr src/prerender.tsx --outDir dist-ssr`:
// put the landing page's HTML into dist/index.html so crawlers get real text without running JS.
// The same index.html is the fallback for every other route (nginx try_files, PWA navigateFallback),
// so a tiny head script hides the prerendered markup unless the path is "/". React replaces it on start.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
// Optional argument: the build folder (default dist), e.g. when building next to the live one.
const dist = `${root}${process.argv[2] ?? "dist"}`;
const indexPath = `${dist}/index.html`;
const swPath = `${dist}/sw.js`;
const ssrPath = `${root}dist-ssr/prerender.js`;

const { render } = await import(pathToFileURL(ssrPath).href);
const body = render();
if (!body.includes("<h1")) throw new Error("prerender: landing page rendered without an <h1>");

const before = readFileSync(indexPath, "utf8");
const marker = '<div id="root"></div>';
if (!before.includes(marker)) throw new Error("prerender: #root placeholder not found in dist/index.html");

// Same theme rule as ThemeContext (stored choice, else the OS), applied before first paint.
const script =
  '(function(){var d=document.documentElement;' +
  'if(location.pathname!=="/")d.setAttribute("data-shell","");' +
  'try{var t=localStorage.getItem("theme");if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))d.classList.add("dark")}catch(e){}' +
  "})()";
// The content security policy only runs this script by its hash.
const hash = `'sha256-${createHash("sha256").update(script).digest("base64")}'`;
if (!readFileSync(new URL("../../deploy/nginx-security-headers.conf", import.meta.url), "utf8").includes(hash))
  throw new Error(`prerender: put ${hash} into script-src in deploy/nginx-security-headers.conf`);
const headScript =
  `<script>${script}</script>` +
  "<style>html[data-shell] [data-prerendered]{display:none}</style>";

const after = before
  .replace("</head>", `    ${headScript}\n  </head>`)
  .replace(marker, `<div id="root"><div data-prerendered>${body}</div></div>`);
writeFileSync(indexPath, after);

// Keep the service worker's precache entry for index.html in step with the new content.
const md5 = (s) => createHash("md5").update(s).digest("hex");
const sw = readFileSync(swPath, "utf8");
const oldRev = md5(before);
if (sw.includes(oldRev)) writeFileSync(swPath, sw.replace(oldRev, md5(after)));
else console.warn("prerender: index.html revision not found in sw.js; service worker left as is");

rmSync(`${root}dist-ssr`, { recursive: true, force: true });
console.log(`prerender: landing page written into ${dist}/index.html (${body.length} chars)`);
