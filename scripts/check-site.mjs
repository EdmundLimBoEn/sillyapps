#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "site");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const js = fs.readFileSync(path.join(root, "waitlist.js"), "utf8");
const page = `${html}\n${css}\n${js}`;

const required = [
  ["title", /<title>Silly Apps, small free apps by Edmund Lim<\/title>/],
  ["meta description", /<meta name="description" content="sillyapps is Edmund Lim's list of small free apps\./],
  ["canonical", /<link rel="canonical" href="https:\/\/sillyapps\.co\/">/],
  ["og:title", /<meta property="og:title" content="Silly Apps, small free apps by Edmund Lim">/],
  ["og:description", /<meta property="og:description"/],
  ["og:image", /<meta property="og:image" content="https:\/\/sillyapps\.co\/assets\/og\.png">/],
  ["og:url", /<meta property="og:url" content="https:\/\/sillyapps\.co\/">/],
  ["twitter:card", /<meta name="twitter:card" content="summary_large_image">/],
  ["Notepad", /<h3>Notepad<\/h3>/],
  ["Notepad JSON-LD", /"name": "Notepad"/],
  ["Notepad web app", /href="https:\/\/np\.sillyapps\.co"/],
  ["Notepad JSON-LD URL", /"url": "https:\/\/np\.sillyapps\.co\/"/],
  ["UsageWidget", /UsageWidget/],
  ["Stage Wand", /Stage Wand/],
  ["Stage Wand GitHub", /https:\/\/github\.com\/EdmundLimBoEn\/stage-wand/],
  ["Stage Wand hosts", /Mac, Windows, Linux host/],
  ["Stage Wand remotes", /iPhone, Android remote/],
  ["Stage Wand JSON-LD OS", /"operatingSystem": "macOS, Windows, Linux, iOS, Android"/],
  ["Snippets card", /<article id="snippets" class="app-card" data-app="snippets"/],
  ["Snippets DMG", /https:\/\/github\.com\/EdmundLimBoEn\/snippets\/releases\/latest\/download\/Snippets\.dmg/],
  ["Snippets source", /https:\/\/github\.com\/EdmundLimBoEn\/snippets"/],
  ["Snippets download tip", /<dialog id="snippets-download"[\s\S]*hyperkey\.app[\s\S]*karabiner-elements/],
  ["Snippets tip trigger", /showModal\(\)/],
  ["waitlist heading", /id="waitlist-heading">Join the waitlist</],
  ["waitlist form", /data-waitlist-form/],
  ["email field", /id="waitlist-email"/],
  ["name field", /id="waitlist-name"/],
  ["honeypot", /name="company"/],
  ["privacy line", /Emails are only used to tell you when an app launches\./],
  ["waitlist endpoint", /\/api\/waitlist/],
  ["theme toggle", /data-theme-toggle/],
  ["theme script", /\/theme\.js/],
  ["share QR image", /<img src="\/assets\/sillyapps-qr\.svg"[^>]*alt="QR code linking to https:\/\/sillyapps\.co"/],
  ["dark theme-color", /theme-color" content="#0A0A0B" media="\(prefers-color-scheme: dark\)"/],
  ["text-only header wordmark", /<a class="wordmark" href="\/" aria-label="sillyapps home">sillyapps<\/a>/],
];

const banned = [
  ["TestFlight", /testflight/i],
  ["App Store CTA", /app store/i],
  ["Apple store host", /apps\.apple\.com/i],
  ["iTunes host", /itunes\.apple\.com/i],
  ["Play Store CTA", /play store/i],
  ["Play Store host", /play\.google\.com/i],
  ["Microsoft Store host", /apps\.microsoft\.com/i],
  ["old LMR name", /Lazy Man's Reminders/],
  ["old LMR host", /lmr\.sillyapps\.co/i],
  ["LMR board", /lmr\.edmundlim\.systems/i],
  ["UsageWidget host", /usagewidget\.edmundlim\.systems/i],
  ["Get it CTA", /get it on/i],
  ["smiley wordmark mark", /wordmark-mark/],
];

const missing = required
  .filter(([name, re]) => !(name === "waitlist endpoint" ? re.test(page) : re.test(html)))
  .map(([name]) => name);
if (missing.length) {
  console.error("Missing:", missing.join(", "));
  process.exit(1);
}

if (/border-radius:\s*999px/.test(css)) {
  console.error("Pill radii (999px) remain; use nested control radii");
  process.exit(1);
}

const eyebrowRule = css.match(/\.eyebrow\s*\{[^}]*\}/);
if (eyebrowRule && /text-transform:\s*uppercase/.test(eyebrowRule[0])) {
  console.error(".eyebrow must stay sentence case (no uppercase transform)");
  process.exit(1);
}

const heroEmRule = css.match(/\.hero h1 em\s*\{[^}]*\}/);
if (heroEmRule && /font-style:\s*italic/.test(heroEmRule[0])) {
  console.error("hero em must not use italic for emphasis");
  process.exit(1);
}

if (/\.hero-meta li::before/.test(css)) {
  console.error("hero-meta must not use accent bullet dots");
  process.exit(1);
}

const favicon = fs.readFileSync(path.join(root, "favicon.svg"), "utf8");
if (/<circle/.test(favicon)) {
  console.error("favicon must not be a face");
  process.exit(1);
}

// Notepad is released, so its App Store link is allowed: the card button
// (https://apps.apple.com/app/id6799138197, labelled "Download on the App Store")
// and the matching JSON-LD installUrl. Any other store link is still banned.
const notepadCard = html.match(
  /<article class="app-card" data-app="lazy-mans-reminders"[\s\S]*?<\/article>/,
);
const notepadJsonLd = html.match(
  /\{\s*"@type": "SoftwareApplication",\s*"name": "Notepad"[\s\S]*?\n {10}\}/,
);
const allowedNotepadAppStore = [
  '<a class="btn btn-ghost" href="https://apps.apple.com/app/id6799138197">Download on the App Store</a>',
];
const allowedNotepadInstallUrl = '"installUrl": "https://apps.apple.com/app/id6799138197"';
let scanPage = page;
if (notepadCard) {
  let card = notepadCard[0];
  for (const allowed of allowedNotepadAppStore) card = card.replace(allowed, "");
  scanPage = scanPage.replace(notepadCard[0], card);
}
if (notepadJsonLd) {
  scanPage = scanPage.replace(
    notepadJsonLd[0],
    notepadJsonLd[0].replace(allowedNotepadInstallUrl, ""),
  );
}

const leaked = banned.filter(([, re]) => re.test(scanPage)).map(([name]) => name);
if (leaked.length) {
  console.error("Banned store or outbound CTA still present:", leaked.join(", "));
  process.exit(1);
}

const stageWandCard = html.match(
  /<article class="app-card" data-app="stage-wand"[\s\S]*?<\/article>/,
);
if (!stageWandCard) {
  console.error("Stage Wand card missing");
  process.exit(1);
}
const stageWandHrefs = [...stageWandCard[0].matchAll(/href="([^"]+)"/g)]
  .map((match) => match[1])
  .sort();
const expectedStageWandHrefs = [
  "https://github.com/EdmundLimBoEn/stage-wand",
  "https://github.com/EdmundLimBoEn/stage-wand/releases",
].sort();
if (stageWandHrefs.join("|") !== expectedStageWandHrefs.join("|")) {
  console.error(
    "Stage Wand card links must be GitHub releases and source only:",
    stageWandHrefs.join(", ") || "(none)",
  );
  process.exit(1);
}

const robots = fs.readFileSync(path.join(root, "robots.txt"), "utf8");
if (!/Disallow: \/admin\b/.test(robots)) {
  console.error("robots.txt must disallow /admin");
  process.exit(1);
}

for (const file of ["assets/og.png", "assets/apple-touch-icon.png", "favicon.svg", "styles.css", "waitlist.js", "theme.js", "404.html", "robots.txt", "_headers", "admin/index.html", "admin/admin.js"]) {
  const full = path.join(root, file);
  if (!fs.existsSync(full)) {
    console.error("Missing file:", file);
    process.exit(1);
  }
}

if (fs.existsSync(path.join(root, "apps.js"))) {
  console.error("Stale placeholder script still present: apps.js");
  process.exit(1);
}

const adminHtml = fs.readFileSync(path.join(root, "admin/index.html"), "utf8");
if (!/noindex/.test(adminHtml) || !/data-login-form/.test(adminHtml) || !/data-theme-toggle/.test(adminHtml)) {
  console.error("admin page must be noindex and include the token form and theme toggle");
  process.exit(1);
}

if (!/light-dark\(/.test(css) || !/--err:/.test(css) || !/--btn:/.test(css)) {
  console.error("styles.css must define light-dark theme tokens including --err and --btn");
  process.exit(1);
}

console.log("site checks passed");

// The share QR must stay dark-on-white (not themed) so it scans in dark mode.
const qrSvg = fs.readFileSync(path.join(root, "assets", "sillyapps-qr.svg"), "utf8");
if (!/<path fill="#fff" d="M0 0h33v33h-33z"\/>/.test(qrSvg) || !/stroke="#000"/.test(qrSvg) || /currentColor|light-dark|prefers-color-scheme/.test(qrSvg)) {
  console.error("Share QR must be a fixed black-on-white SVG with a quiet zone");
  process.exit(1);
}
