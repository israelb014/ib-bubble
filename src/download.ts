// Download page: big buttons that point at the files of the latest GitHub Release.
import './ui/style.css';
import './download.css';
import { icon } from './art/icons';
import { mascotSVG } from './art/mascot';
import { ballSVG } from './art/ball';
import { THEMES } from './art/palette';

const REPO = 'israelb014/ib-bubble';
const enc = (s: string) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
const root = document.getElementById('dl')!;

const card = (id: string, cls: string, ic: string, title: string, sub: string, href: string | null) => `
<a id="${id}" class="btn ${cls} dlbtn" ${href ? `href="${href}"` : ''}>
  <span class="ic">${ic}</span>
  <span class="tx"><b>${title}</b><small>${sub}</small></span>
</a>`;

root.innerHTML = `
<div class="bubbles">${THEMES[0].balls.concat(THEMES[2].balls).map((c, i) => `<img src="${enc(ballSVG(c))}" style="--i:${i}">`).join('')}</div>
<header>
  <div class="logo small"><span class="l1">IB</span><span class="l2">Bubble</span></div>
  <p class="tag">פוצצו את כל הבועות! לבד או עם חבר, בדפדפן, בטלפון, בטלוויזיה ובמחשב.</p>
  <div class="pill ver">גרסה אחרונה: <span class="num" id="ver">...</span></div>
</header>
<section class="grid">
  ${card('web', 'green', icon('play', 54, '#fff'), 'שחק בדפדפן', 'בלי התקנה, תמיד הגרסה האחרונה', './')}
  ${card('apk', 'blue', icon('android', 54, '#fff'), 'Android', 'טלפון, טאבלט וסטרימר טלוויזיה (APK)', null)}
  ${card('win', 'purple', icon('windows', 50, '#fff'), 'Windows', 'קובץ התקנה', null)}
  ${card('winp', 'gray', icon('windows', 50, '#33405a'), 'Windows נייד', 'בלי התקנה (portable)', null)}
  ${card('lin', 'orange', icon('linux', 54, '#fff'), 'Linux', 'AppImage', null)}
</section>
<section class="card help">
  <h2>איך מתקינים?</h2>
  <ol>
    <li><b>Android:</b> מורידים את קובץ ה-APK, פותחים אותו ומאשרים "התקנה ממקור לא ידוע". בטלוויזיה אפשר להעביר את הקובץ עם אפליקציית שליחת קבצים.</li>
    <li><b>Windows:</b> מורידים ומריצים את קובץ ההתקנה. אם מופיעה אזהרה כחולה לוחצים "מידע נוסף" ואז "הפעל בכל זאת".</li>
    <li><b>Linux:</b> מורידים את ה-AppImage, מסמנים אותו כקובץ הרצה ומפעילים.</li>
  </ol>
  <p>הגרסאות המותקנות בודקות לבד אם יש גרסה חדשה ומציעות להוריד אותה.</p>
</section>
<img class="m1" src="${enc(mascotSVG(0, 'wave'))}" alt=""><img class="m2" src="${enc(mascotSVG(1, 'thumbs'))}" alt="">
<footer><a href="https://github.com/${REPO}/releases">כל הגרסאות</a></footer>`;

async function load() {
  const set = (id: string, url?: string) => {
    const a = document.getElementById(id) as HTMLAnchorElement;
    if (url) { a.href = url; a.classList.remove('off'); } else a.classList.add('off');
  };
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    document.getElementById('ver')!.textContent = String(j.tag_name).replace(/^v/, '');
    const find = (re: RegExp) => (j.assets as { name: string; browser_download_url: string }[]).find((a) => re.test(a.name))?.browser_download_url;
    set('apk', find(/\.apk$/i)); set('win', find(/-setup\.exe$/i)); set('winp', find(/-portable\.exe$/i)); set('lin', find(/\.AppImage$/i));
  } catch {
    document.getElementById('ver')!.textContent = '—';
    for (const id of ['apk', 'win', 'winp', 'lin']) set(id, `https://github.com/${REPO}/releases/latest`);
  }
}
void load();
