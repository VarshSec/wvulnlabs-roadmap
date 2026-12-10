/**
 * Render the social preview image (1280×640) with Chromium.
 *
 * Usage:
 *   npm run og:image
 *
 * Writes public/og-image.png. The card is plain HTML and CSS, so the text is
 * exact — no image-generation guessing.
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { launchOptions } from './lib/chromium.mjs';

const logo = readFileSync('public/logo.svg', 'utf8');
const logoSrc = `data:image/svg+xml;base64,${Buffer.from(logo).toString('base64')}`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0;
    width: 1280px;
    height: 640px;
    background: radial-gradient(1200px 600px at 85% -10%, #0f2a1e 0%, #080b0a 55%);
    color: #e6efe9;
    font-family: "Segoe UI", system-ui, sans-serif;
    padding: 72px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .brand { display: flex; align-items: center; gap: 22px; }
  .brand img { width: 92px; height: 92px; }
  .brand .name { font-size: 26px; letter-spacing: .28em; color: #4ee08a; font-weight: 700; }
  h1 { font-size: 68px; line-height: 1.06; margin: 0; letter-spacing: -0.02em; }
  h1 span { color: #4ee08a; }
  p { font-size: 24px; line-height: 1.5; margin: 18px 0 0; color: #9fb0a7; max-width: 900px; }
  .stats { display: flex; gap: 28px; font-size: 17px; color: #9fb0a7; }
  .stats b { color: #e6efe9; font-size: 22px; display: block; }
  .meta { display: flex; gap: 14px; font-size: 18px; color: #9fb0a7; }
  .pill { border: 1px solid #24352c; border-radius: 999px; padding: 8px 18px; }
</style>
</head>
<body>
  <div class="brand">
    <img src="${logoSrc}" alt="" />
    <div class="name">WVULNLABS</div>
  </div>
  <div>
    <h1>Web vulnerability<br />practice, <span>measured</span>.</h1>
    <p>An open-source cybersecurity workbench for real training labs, timed practice, spaced reviews and mastery.</p>
  </div>
  <div class="stats">
    <span><b>712</b>practice targets</span>
    <span><b>642</b>labs</span>
    <span><b>32</b>vulnerability classes</span>
    <span><b>17</b>views</span>
  </div>
  <div class="meta">
    <span class="pill">React 19</span>
    <span class="pill">Cloudflare Pages</span>
    <span class="pill">D1</span>
    <span class="pill">MIT</span>
    <span class="pill">github.com/VarshSec/wvulnlabs-roadmap</span>
  </div>
</body>
</html>`;

const browser = await chromium.launch(launchOptions());
const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: 'load' });
const buffer = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1280, height: 640 } });
await browser.close();

writeFileSync('public/og-image.png', buffer);
console.log('wrote public/og-image.png');
