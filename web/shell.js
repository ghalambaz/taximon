/* The app around every Taximon page: menu, search, profile and progress. */
{
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pct = (d, t) => t ? Math.round(100 * Math.min(d, t) / t) : 0;
const ICONS = {power:'<path d="M12 3v9M6.3 7a8 8 0 1 0 11.4 0"/>', law:'<path d="M12 3v18M8 21h8M4 7h16M7 7l-3 7a3 3 0 0 0 6 0zM17 7l-3 7a3 3 0 0 0 6 0z"/>', home:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>', form:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  spark:'<path d="M12 3l1.9 4.6L18.5 9.5l-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z"/>', book:'<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>',
  years:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>', check:'<path d="M5 12l5 5L20 7"/>', gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  link:'<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>', moon:'<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>', menu:'<path d="M4 6h16M4 12h16M4 18h16"/>', search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'};
/* language of the frame and the course book: English (left to right) or Farsi (right to left) */
const lang = localStorage.getItem('taximon:lang') === 'fa' ? 'fa' : 'en';
document.documentElement.lang = lang; document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
const FA = {'Overview':'نمای کلی','Dashboard':'داشبورد','Tax interview':'پرسش‌نامه‌ی مالیاتی','Law book':'کتاب قانون','Course book':'کتاب آموزشی','Advisor':'مشاور','Lessons':'درس‌ها',
  'My records':'پرونده‌ی من','Tax years':'سال‌های مالیاتی','Documents':'مدارک','Saved chats':'گفتگوهای ذخیره‌شده','Settings':'تنظیمات','AI services':'سرویس‌های هوش مصنوعی','References':'منابع',
  'Theme':'پوسته','Your progress':'پیشرفت شما','Recent chats':'گفتگوهای اخیر','New':'جدید','Tasks done, last 14 days':'کارهای ۱۴ روز اخیر','No saved chats yet.':'هنوز گفتگویی ذخیره نشده است.',
  'Wage statement':'گواهی حقوق','German terms':'واژه‌های آلمانی','Stop Taximon':'خاموش کردن تاکسیمون','Taximon is stopped':'تاکسیمون خاموش شد','Your answers are saved. Start it again with:':'پاسخ‌ها ذخیره شده‌اند. برای شروع دوباره:','Your tax space':'فضای مالیاتی شما','Private by design. Check every answer before filing.':'خصوصی است. پیش از ارسال هر پاسخ را بررسی کنید.',
  'Taximon is a learning assistant, not a tax advisor.':'تاکسیمون دستیار آموزشی است، نه مشاور مالیاتی.','Helpful reminder':'یادآوری','Keep your yearly wage statement (Lohnsteuerbescheinigung) nearby. You can stop and return at any time.':'گواهی سالانه‌ی حقوق (Lohnsteuerbescheinigung) را دم دست داشته باشید. هر وقت خواستید می‌توانید ادامه دهید.',
  'Documents to collect':'مدارک لازم','Your return':'اظهارنامه‌ی شما','No numbers yet.':'هنوز عددی وارد نشده است.','Start the interview':'شروع پرسش‌نامه','Return':'اظهارنامه','Complete':'کامل','In progress':'در حال انجام',
  'Tax for the year':'مالیات سال','Estimated refund, not a guarantee':'برآورد استرداد، بدون تضمین','Estimated extra payment':'برآورد پرداخت اضافه','Interview progress':'پیشرفت پرسش‌نامه','Next steps':'گام‌های بعدی',
  'Search lessons and pages, or ask a question…':'جستجو در درس‌ها و صفحه‌ها یا پرسیدن سؤال…'};
const t = s => lang === 'fa' && FA[s] || s;
const icon = n => `<svg><use href="#i-${n}"/></svg>`;
const MENU = [
  ['Overview', [['/', 'Dashboard', 'home'], ['/interview.html', 'Tax interview', 'form'], ['/statement.html', 'Wage statement', 'form'], ['/terms.html', 'German terms', 'check'], ['/book.html', 'Course book', 'book'], ['/laws.html', 'Law book', 'law'], ['/advisor.html', 'Advisor', 'spark'], ['/#lessons', 'Lessons', 'book']]],
  ['My records', [['/#years', 'Tax years', 'years'], ['/#documents', 'Documents', 'check'], ['/advisor.html#chats', 'Saved chats', 'spark']]],
  ['Settings', [['/ai.html', 'AI services', 'gear'], ['/sources.html', 'References', 'link']]]];
const ring = (p, face) => { const r = 52, c = 2 * Math.PI * r; return `<div class="ring"><svg viewBox="0 0 118 118"><circle class="bg" cx="59" cy="59" r="${r}"/><circle class="fg" cx="59" cy="59" r="${r}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/></svg><div class="face">${face}</div><span class="pct">${p}%</span></div>`; };
const eur = v => (v < 0 ? '−' : '') + '€' + Math.abs(Math.round(v)).toLocaleString('en-US');
const mini = p => { const c = 2 * Math.PI * 8; return `<svg class="mini" viewBox="0 0 22 22"><circle class="bg" cx="11" cy="11" r="8"/><circle class="fg" cx="11" cy="11" r="8" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}"/></svg>`; };

const theme = localStorage.getItem('course:theme'); if(theme) document.documentElement.dataset.theme = theme;
const page = $('#page');
const app = document.createElement('div'); app.className = 'app';
app.innerHTML = `<aside class="side"><a class="logo" href="/"><b>T</b><span>taximon</span></a>
  ${MENU.map(([h, list], i) => `<h4>${t(h)}</h4><nav>${list.map(([href, name, ic]) => `<a href="${href}">${icon(ic)}${t(name)}</a>`).join('')}${i === MENU.length - 1 ? `<button class="navbtn" id="theme">${icon('moon')}<span></span></button><button class="navbtn" id="lang">${icon('link')}<span>${lang === 'fa' ? 'English' : 'فارسی'}</span></button><button class="navbtn" id="stop">${icon('power')}<span>${t('Stop Taximon')}</span></button>` : ''}</nav>`).join('')}<div class="privacy"><b>${t('Your tax space')}</b>${t('Private by design. Check every answer before filing.')}</div></aside>
  <main class="main"><div class="topbar"><button class="menu" id="menu" aria-label="Menu">${icon('menu')}</button>
  <label class="search">${icon('search')}<input id="q" type="search" placeholder="${t('Search lessons and pages, or ask a question…')}" autocomplete="off" aria-label="Search"><kbd>/</kbd></label><div class="results" id="results" hidden></div><button class="iconbtn" id="shade" aria-label="Toggle light and dark">◐</button><div class="avatar" id="avatar"></div></div></main>
  <aside class="right"></aside>`;
document.body.prepend(app);
document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${Object.entries(ICONS).map(([n, d]) => `<symbol id="i-${n}" viewBox="0 0 24 24">${d}</symbol>`).join('')}</defs></svg>`);
$('main.main', app).append(page);
document.head.append(Object.assign(document.createElement('script'), {src:'/terms.js'}));

$('#stop').onclick = async () => {
  const r = await fetch('/api/quit', {method:'POST', headers:{'X-Course':'1'}}).catch(() => null);
  if(r && r.ok) document.body.innerHTML = `<div class="stopped"><h1>${t('Taximon is stopped')}</h1><p>${t('Your answers are saved. Start it again with:')}</p><code dir="ltr">make run</code></div>`;
};
$('#lang').onclick = () => { localStorage.setItem('taximon:lang', lang === 'fa' ? 'en' : 'fa'); location.reload(); };
const themeLabel = () => $('#theme span').textContent = t('Theme') + ': ' + (localStorage.getItem('course:theme') || 'auto');
$('#theme').onclick = () => { const o = [null, 'light', 'dark'], next = o[(o.indexOf(localStorage.getItem('course:theme')) + 1) % 3];
  if(next){ localStorage.setItem('course:theme', next); document.documentElement.dataset.theme = next; } else { localStorage.removeItem('course:theme'); delete document.documentElement.dataset.theme; } themeLabel(); };
themeLabel();
$('#shade').onclick = () => { const dark = (localStorage.getItem('course:theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
  localStorage.setItem('course:theme', dark ? 'light' : 'dark'); document.documentElement.dataset.theme = dark ? 'light' : 'dark'; themeLabel(); };
$('#menu').onclick = () => document.body.classList.toggle('navopen');
function mark(){
  const here = location.pathname + location.hash;
  const links = [...document.querySelectorAll('.side nav a')], best = links.find(a => a.getAttribute('href') === here) || links.find(a => a.getAttribute('href') === location.pathname);
  links.forEach(a => a.classList.toggle('on', a === best));
  document.body.classList.remove('navopen');
}
addEventListener('hashchange', mark); mark();

let lessons = [];
function returnPanel(years){
  const T = window.Taximon, year = Object.keys(years).filter(y => T.RULES[y] && years[y].built).sort().pop();
  const reminder = `<section><h3>${t('Helpful reminder')}</h3><p class="note">${t('Keep your yearly wage statement (Lohnsteuerbescheinigung) nearby. You can stop and return at any time.')}</p><a class="go" href="/#documents">${t('Documents to collect')} →</a></section>`;
  if(!year) return `<section><h3>${t('Your return')}</h3><p class="note">${t('No numbers yet.')}</p><a class="go" href="/interview.html">${t('Start the interview')} →</a></section>${reminder}`;
  const d = years[year], c = T.compute(d, year), all = d.pagesTotal || 0, seen = Math.min((d.pagesSeen || []).length, all), p = pct(seen, all);
  const quests = T.quests(d, year), now = quests.findIndex(q => !q.done), from = Math.max(0, Math.min((now < 0 ? quests.length : now) - 2, quests.length - 4));
  return `<section><h3>${t('Return')} ${year} <span class="tag">${now < 0 && p === 100 ? t('Complete') : t('In progress')}</span></h3>
      <span class="money">${eur(c.refund == null ? c.due : Math.abs(c.refund))}</span><small>${t(c.refund == null ? 'Tax for the year' : c.refund >= 0 ? 'Estimated refund, not a guarantee' : 'Estimated extra payment')}</small>
      <div class="line"><span>${t('Interview progress')}</span><b>${p}%</b></div><div class="prog"><i style="width:${p}%"></i></div></section>
    <section><h3>${t('Next steps')}</h3><div class="steps">${quests.slice(from, from + 4).map((q, i) => `<div class="step ${q.done ? 'done' : from + i === now ? 'current' : ''}"><b>${q.done ? '✓' : from + i + 1}</b><span>${esc(q.title)}</span></div>`).join('')}</div></section>${reminder}`;
}
async function load(){
  const h = await (await fetch('/api/home')).json();
  const track = (h.tracks || []).find(t => t.id === 'taximon') || {parts: [], done: 0, tasks: 0};
  lessons = track.parts.flatMap(p => p.sections.filter(s => s.ready).map(s => ({...s, part: p})));
  const max = Math.max(4, ...h.activity.map(d => d.count)), W = 290, H = 120, bw = W / h.activity.length, total = h.activity.reduce((a, d) => a + d.count, 0);
  const bars = h.activity.map((d, i) => { const y = d.count ? Math.max(6, (H - 22) * d.count / max) : 4;
    return `<rect class="b ${d.count ? '' : 'zero'}" x="${i * bw + 3}" y="${H - 20 - y}" width="${bw - 6}" height="${y}" rx="4"><title>${d.day}: ${d.count} tasks</title></rect>`; }).join('');
  const chats = await (await fetch('/api/chats')).json();
  const state = await (await fetch('/t/taximon/api/state')).json() || {};
  $('#avatar').textContent = (h.name || '?').slice(0, 2).toUpperCase(); $('#avatar').title = h.name;
  $('.right').innerHTML = `<div id="ret">${returnPanel((state.notes || {}).years || {})}</div>
    <section><h3>${t('Tasks done, last 14 days')}</h3><div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${total} tasks in 14 days">${bars}</svg><div class="sum">${total} tasks · ${track.done} / ${track.tasks}</div></div></section>
    <section><h3>${t('Recent chats')} <a href="/advisor.html">${t('New')}</a></h3><div class="clist">${chats.slice(0, 4).map(c => `<div class="it"><a class="tl" href="/advisor.html?chat=${c.id}"><span><b>${esc(c.title)}</b><small>${esc(c.updated)}</small></span></a></div>`).join('') || `<p class="note">${t('No saved chats yet.')}</p>`}</div></section>
    <small>${t('Taximon is a learning assistant, not a tax advisor.')}</small>`;
  return {home: h, track, chats};
}
/* send a chat to the advisor; each line of the reply goes to on(message) */
async function advise(body, on){
  const r = await fetch('/api/advisor', {method:'POST', headers:{'X-Course':'1', 'Content-Type':'application/json'}, body: JSON.stringify(body)});
  if(!r.ok) throw new Error('status ' + r.status);
  const rd = r.body.getReader(), dec = new TextDecoder(); let buf = '';
  for(;;){ const {done, value} = await rd.read(); if(done) break;
    buf += dec.decode(value, {stream:true}); const lines = buf.split('\n'); buf = lines.pop();
    lines.filter(Boolean).forEach(l => on(JSON.parse(l))); }
}
const safe = t => DOMPurify.sanitize(marked.parse(t), {FORBID_TAGS:['img', 'style', 'form'], FORBID_ATTR:['style']});
const showReturn = years => { const e = $('#ret'); if(e) e.innerHTML = returnPanel(years); };
window.Shell = {showReturn, esc, pct, mini, ring, advise, safe, lang, load: load()};
window.Shell.load.catch(e => { $('.right').innerHTML = `<p class="warn">Progress did not load: ${esc(e.message)}</p>`; });

/* search: lessons, pages, or send the words to the advisor */
const q = $('#q'), box = $('#results');
const hits = () => { const v = q.value.trim().toLowerCase(); if(!v) return [];
  const pages = MENU.flatMap(m => m[1]).map(([href, t]) => [t, 'page', href]);
  const all = [...lessons.map(s => [s.title, s.part.title, '/t/taximon/#' + s.id]), ...pages];
  return [...all.filter(x => (x[0] + ' ' + x[1]).toLowerCase().includes(v)).slice(0, 8), [`Ask the advisor: “${q.value.trim()}”`, 'AI', '/advisor.html?q=' + encodeURIComponent(q.value.trim())]]; };
const draw = () => { const l = hits(); box.hidden = !l.length; box.innerHTML = l.map(x => `<a href="${esc(x[2])}"><span>${esc(x[0])}</span><small>${esc(x[1])}</small></a>`).join(''); };
q.oninput = q.onfocus = draw; q.onblur = () => setTimeout(() => box.hidden = true, 200);
q.onkeydown = e => { if(e.key === 'Enter'){ const l = hits(); if(l.length) location.href = l[0][2]; } if(e.key === 'Escape'){ q.value = ''; box.hidden = true; q.blur(); } };
addEventListener('keydown', e => { if(e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){ e.preventDefault(); q.focus(); } });
}
