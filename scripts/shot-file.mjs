// Dev helper: screenshot a local HTML file. Usage: node scripts/shot-file.mjs in.html out.png [w] [h]
import { chromium } from 'playwright-core';
const [, , inp, out, w = 1700, h = 400] = process.argv;
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
await p.goto('file://' + new URL(inp, 'file://' + process.cwd() + '/').pathname);
await p.waitForTimeout(400);
await p.screenshot({ path: out });
await b.close();
