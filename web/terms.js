/* German tax and insurance words explain themselves on hover, on every page.
   book/glossary.json rows: term, German, English, Farsi, other words that mean it ("a|b"), group. */
(() => {
if(window.Terms) return;
const fa = localStorage.getItem('taximon:lang') === 'fa';
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;'}[c]));
const css = document.createElement('style');
css.textContent = `.term{border-bottom:1px dotted #16a374;cursor:help}
.term .tip{display:none;position:fixed;z-index:60;width:min(330px,calc(100vw - 24px));padding:12px 14px;border-radius:12px;border:1px solid light-dark(#e2e9e5,#304139);background:light-dark(#fff,#18221e);color:light-dark(#17231f,#edf5f0);box-shadow:0 14px 40px -12px #0005;font:400 13.5px/1.6 system-ui,sans-serif;text-align:start;text-indent:0;white-space:normal;text-transform:none;letter-spacing:0}
.term .tip span,.term .tip strong{display:block;margin:4px 0}.term .tip b{color:#0f9067;font-size:11px;margin-inline-end:6px}
.term:hover .tip,.term:focus .tip{display:block}`;
document.head.append(css);

let map, pattern;
const SKIP = 'a, button, h1, input, textarea, select, option, code, pre.law, nav, script, style, .term';
/* each term once per page: the first place it appears */
function explain(root){
  const seen = new Set([...root.querySelectorAll('.term')].map(e => e.dataset.term)), walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while(walk.nextNode()) if(!walk.currentNode.parentElement.closest(SKIP)) nodes.push(walk.currentNode);
  for(const node of nodes){
    const s = node.nodeValue, bits = []; let at = 0;
    for(const m of s.matchAll(pattern)){
      const g = map.get(m[0].toLowerCase()); if(!g || seen.has(g[0])) continue; seen.add(g[0]);
      const span = document.createElement('span'); span.className = 'term'; span.tabIndex = 0; span.dataset.term = g[0]; span.textContent = m[0];
      const tip = document.createElement('span'); tip.className = 'tip'; tip.setAttribute('role', 'tooltip');
      tip.innerHTML = `<strong lang="de" dir="ltr">${esc(g[0])}</strong><span lang="de" dir="ltr"><b>DE</b>${esc(g[1])}</span><span lang="en" dir="ltr"><b>EN</b>${esc(g[2])}</span>${fa ? `<span lang="fa" dir="rtl">${esc(g[3])}</span>` : ''}`;
      span.append(tip); bits.push(s.slice(at, m.index), span); at = m.index + m[0].length;
    }
    if(bits.length){ bits.push(s.slice(at)); node.replaceWith(...bits); }
  }
}
/* put the card next to the word, inside the window */
function place(e){
  const t = e.target.closest && e.target.closest('.term'); if(!t) return;
  const tip = t.querySelector('.tip'), w = t.getBoundingClientRect();
  tip.style.left = '0'; tip.style.top = '0'; tip.style.display = 'block';
  const h = tip.offsetHeight, width = tip.offsetWidth; tip.style.display = '';
  tip.style.left = Math.max(12, Math.min(w.left, innerWidth - width - 12)) + 'px';
  tip.style.top = (w.bottom + h + 8 > innerHeight && w.top > h ? w.top - h : w.bottom) + 'px';
}
addEventListener('mouseover', place); addEventListener('focusin', place);

window.Terms = fetch('/book/glossary.json').then(r => { if(!r.ok) throw new Error('glossary: ' + r.status); return r.json(); }).then(rows => {
  map = new Map();
  for(const g of rows) for(const w of [g[0], ...(g[4] || '').split('|')]) if(w) map.set(w.toLowerCase(), g);
  const words = [...map.keys()].sort((a, z) => z.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  pattern = new RegExp(`(?<![\\p{L}\\p{M}])(${words.join('|')})(?![\\p{L}\\p{M}])`, 'giu');
  const root = document.querySelector('#page') || document.querySelector('.content main') || document.querySelector('main');
  if(!root || location.pathname === '/terms.html') return rows;
  let timer;
  const watch = new MutationObserver(() => { clearTimeout(timer); timer = setTimeout(run, 80); });
  const run = () => { watch.disconnect(); explain(root); watch.observe(root, {childList:true, subtree:true, characterData:true}); };
  run();
  return rows;
}).catch(e => { console.error(e); return []; });
})();
