/* "Learn German Laws (Taxes)": chapters in the order you need them, in English or Farsi.
   Text: book/en.md and book/fa.md ("=== id" starts a chapter); order and laws: book/meta.json;
   hover definitions: book/glossary.json (term, German, English, Farsi). */
{
const {esc, safe, lang} = Shell, fa = lang === 'fa', main = document.querySelector('#page');
const T = fa ? {title:'آموزش قوانین آلمان (مالیات)', contents:'فهرست فصل‌ها', needs:'پیش‌نیاز', laws:'قانون‌های این فصل', prev:'فصل قبل', next:'فصل بعد', read:'خواندم', done:'خوانده شد',
    ask:'از دستیار درباره‌ی این فصل بپرسید', listed:'فقط فهرست', chapter:'فصل', absent:'در کتابخانه نیست', hint:'برای دیدن معنی، نشانگر را روی واژه‌ی خط‌چین‌دار ببرید.'}
  : {title:'Learn German Laws (Taxes)', contents:'Chapters', needs:'Read first', laws:'Laws in this chapter', prev:'Previous', next:'Next', read:'I have read this', done:'Read',
    ask:'Ask the assistant about this chapter', listed:'listed only', chapter:'chapter', absent:'not in the library', hint:'Hover a dotted word to see what it means.'};
const text = r => { if(!r.ok) throw new Error(r.url + ': ' + r.status); return r.text(); };
let chapters, gloss, book, pattern;
const read = () => new Set(JSON.parse(localStorage.getItem('taximon:read') || '[]'));

async function load(){
  const [md, meta, g, b] = await Promise.all([fetch(`/book/${fa ? 'fa' : 'en'}.md`).then(text), fetch('/book/meta.json').then(text),
    fetch('/book/glossary.json').then(text), fetch('/api/lawbook').then(text)]);
  const parts = Object.fromEntries(md.split(/^=== /m).slice(1).map(p => { const i = p.indexOf('\n'); return [p.slice(0, i).trim(), p.slice(i + 1)]; }));
  chapters = JSON.parse(meta).chapters.map(c => ({...c, md: parts[c.id] || '', title: (parts[c.id] || '').match(/^# (.+)$/m)?.[1] || c.id}));
  gloss = new Map(JSON.parse(g).map(x => [x[0].toLowerCase(), x])); book = JSON.parse(b).laws;
  const words = [...gloss.values()].map(x => x[0]).sort((a, z) => z.length - a.length).map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  pattern = new RegExp(`(?<![\\p{Script=Latin}])(${words.join('|')})(?![\\p{Script=Latin}])`, 'giu');
}

/* underline the first use of each term on the page and give it a definition card */
function explain(root){
  const seen = new Set(), walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while(walk.nextNode()) if(!walk.currentNode.parentElement.closest('a, h1, button, .term')) nodes.push(walk.currentNode);
  for(const node of nodes){
    const s = node.nodeValue, bits = []; let at = 0;
    for(const m of s.matchAll(pattern)){
      const key = m[0].toLowerCase(), g = gloss.get(key); if(!g || seen.has(key)) continue; seen.add(key);
      const span = document.createElement('span'); span.className = 'term'; span.tabIndex = 0; span.textContent = m[0];
      const tip = document.createElement('span'); tip.className = 'tip'; tip.setAttribute('role', 'tooltip');
      tip.innerHTML = `<span lang="de" dir="ltr"><b>DE</b> ${esc(g[1])}</span><span lang="en" dir="ltr"><b>EN</b> ${esc(g[2])}</span>${fa ? `<span lang="fa" dir="rtl">${esc(g[3])}</span>` : ''}`;
      span.append(tip); bits.push(s.slice(at, m.index), span); at = m.index + m[0].length;
    }
    if(bits.length){ bits.push(s.slice(at)); node.replaceWith(...bits); }
  }
  /* keep the card inside the window */
  root.querySelectorAll('.term').forEach(t => t.onmouseenter = t.onfocus = () => { const tip = t.querySelector('.tip'); tip.style.marginLeft = '0';
    const r = tip.getBoundingClientRect(), over = r.right - document.documentElement.clientWidth + 12; if(over > 0) tip.style.marginLeft = `-${over}px`; else if(r.left < 12) tip.style.marginLeft = `${12 - r.left}px`; });
}

/* every law in the library, so nothing is silently left out */
function appendix(){
  const where = Object.fromEntries(chapters.flatMap((c, i) => c.laws.map(slug => [slug, i])));
  const chapterOf = l => where[l.slug] ?? (l.slug === 'estg' ? 2 : undefined);
  const taught = book.filter(l => chapterOf(l) !== undefined).length;
  return `<p><b>${taught} / ${book.length}</b></p><table><tbody>${book.map(l => { const i = chapterOf(l);
    return `<tr><td dir="ltr"><a href="/laws.html#${l.slug}">${esc(l.abbr)}</a></td><td dir="ltr">${esc(l.title)}</td><td class="n">${i === undefined ? `<span class="mute">${T.listed}</span>` : `<a href="#${chapters[i].id}">${T.chapter} ${i + 1}</a>`}</td></tr>`; }).join('')}</tbody></table>`;
}

function render(){
  const id = location.hash.slice(1), i = chapters.findIndex(c => c.id === id), done = read();
  if(i < 0){
    main.innerHTML = `<h1>${T.title}</h1><p class="mute">${T.hint}</p><div class="lawlist">${chapters.map((c, n) =>
      `<a href="#${c.id}"><b>${done.has(c.id) ? '✓' : n + 1}</b><span>${esc(c.title)}${c.needs.length ? `<br><span class="mute">${T.needs}: ${c.needs.map(x => chapters.findIndex(y => y.id === x) + 1).join(', ')}</span>` : ''}</span></a>`).join('')}</div>`;
    return;
  }
  const c = chapters[i], prev = chapters[i - 1], next = chapters[i + 1];
  const laws = c.laws.map(slug => { const l = book.find(x => x.slug === slug); return l ? `<a class="btn" dir="ltr" href="/laws.html#${slug}" title="${esc(l.title)}">${esc(l.abbr)}</a>` : `<span class="tag gray" dir="ltr">${esc(slug)}: ${T.absent}</span>`; }).join(' ');
  main.innerHTML = `<p class="crumbs"><a href="#">${T.contents}</a> › ${i + 1} / ${chapters.length}</p>
    ${c.needs.length ? `<p class="mute">${T.needs}: ${c.needs.map(x => { const y = chapters.find(z => z.id === x); return `<a class="btn" href="#${x}">${done.has(x) ? '✓ ' : ''}${esc(y.title)}</a>`; }).join(' ')}</p>` : ''}
    <article class="book">${safe(c.md)}${id === 'all' ? appendix() : ''}</article>
    ${laws ? `<h3>${T.laws}</h3><p>${laws}</p>` : ''}
    <div class="row"><button id="read">${done.has(id) ? '✓ ' + T.done : T.read}</button><a class="btn" href="/advisor.html?q=${encodeURIComponent(fa ? `درباره‌ی «${c.title}»: ` : `About "${c.title}": `)}">${T.ask}</a></div>
    <div class="row book-nav">${prev ? `<a class="btn" href="#${prev.id}">${T.prev}: ${esc(prev.title)}</a>` : ''}${next ? `<a class="btn main" href="#${next.id}">${T.next}: ${esc(next.title)}</a>` : ''}</div>`;
  explain(main.querySelector('article'));
  main.querySelector('#read').onclick = () => { const s = read(); s.has(id) ? s.delete(id) : s.add(id); localStorage.setItem('taximon:read', JSON.stringify([...s])); render(); };
}
load().then(() => { render(); addEventListener('hashchange', () => { render(); scrollTo(0, 0); }); })
  .catch(e => { main.textContent = 'Could not open the book: ' + e.message; });
}
