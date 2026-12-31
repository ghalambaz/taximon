/* The law book: every law in the library, to read, search and ask about.
   Address: #estg (a law), #estg/9 (§ 9), #estg?full (the whole law on one page). */
{
const {esc, advise, safe} = Shell, main = document.querySelector('#page');
const get = async u => { const r = await fetch(u); if(!r.ok) throw new Error((await r.text()).trim()); return r.json(); };
const href = (slug, ref) => `#${slug}${ref ? '/' + encodeURIComponent(ref.replace(/^§ /, '')) : ''}`;
/* the official text marks sentences with small numbers: "1Werbungskosten …" */
const pretty = t => esc(t).replace(/(^|\n|\) |[.;:] ?)(\d{1,2})(?=[A-ZÄÖÜ])/g, '$1<sup>$2</sup>');
/* one paragraph element per line of the law; numbered and lettered items are indented */
const parts = t => pretty(t).split('\n').filter(x => x.trim()).map(x => `<p${/^\s*\d+[a-z]?\.\s/.test(x) ? ' class="n1"' : /^\s*[a-z]{1,2}\)\s/.test(x) ? ' class="n2"' : ''}>${x.trim()}</p>`).join('');
let book, lessons, names, shown = 0;

async function base(){
  if(book) return;
  const [b, links, track] = await Promise.all([get('/api/lawbook'), get('/lawlinks.json'), get('/t/taximon/track.json')]);
  names = Object.fromEntries(track.parts.flatMap(p => p.lessons.map(l => [l.id, l.title])));
  book = b; lessons = links;
}
const explained = (slug, ref) => Object.entries(lessons).filter(([, list]) => list.some(x => x[0] === slug && (!ref || '§ ' + x[1] === ref || x[1] === ref))).map(([id]) => id);
const lessonLinks = ids => ids.length ? `<p>Explained in the tutorial: ${ids.map(id => `<a class="btn" href="/t/taximon/#${id}">${esc(names[id] || id)}</a>`).join(' ')}</p>` : '';
const lawName = slug => (book.laws.find(l => l.slug === slug) || {abbr: slug});

function home(){
  main.innerHTML = `<h1>Law book</h1><p class="mute">${book.laws.length} laws from gesetze-im-internet.de, the official publication. German text.</p>
    <input id="find" type="search" placeholder="Search laws and paragraphs, for example Entfernungspauschale or Schenkung" aria-label="Search the law"><div id="hits" class="lawlist"></div>
    <div id="cats">${book.categories.map(c => { const list = book.laws.filter(l => l.category === c); return list.length ? `<details data-c ${c === book.categories[0] ? 'open' : ''}><summary><b>${esc(c)}</b> · ${list.length}</summary>
      <div class="lawlist">${list.map(l => `<a href="${href(l.slug)}" data-n="${esc((l.abbr + ' ' + l.title).toLowerCase())}"><b>${esc(l.abbr)}</b><span>${esc(l.title)}</span><small>${l.sections} §</small></a>`).join('')}</div></details>` : ''; }).join('')}</div>
    ${book.laws.length ? '' : '<p class="warn">The library is empty. Open the <a href="/advisor.html">Advisor</a> and press Update laws.</p>'}`;
  let timer, asked = 0;
  main.querySelector('#find').oninput = e => {
    const q = e.target.value.trim(), low = q.toLowerCase();
    main.querySelectorAll('[data-n]').forEach(a => a.hidden = low && !a.dataset.n.includes(low));
    main.querySelectorAll('[data-c]').forEach(d => { d.hidden = !!low && !d.querySelector('[data-n]:not([hidden])'); if(low) d.open = true; });
    clearTimeout(timer);
    timer = setTimeout(async () => { const n = ++asked, hits = q.length > 2 ? await get('/api/laws/search?q=' + encodeURIComponent(q)) || [] : [];
      if(n !== asked || !main.querySelector('#hits')) return;
      main.querySelector('#hits').innerHTML = hits.length ? '<h2>Paragraphs</h2>' + hits.map(s => `<a href="${href(s.slug, s.ref)}"><b>${esc(s.ref)} ${esc(s.law)}</b><span>${esc(s.title)}<br><span class="mute">${esc(s.text)}</span></span></a>`).join('') : ''; }, 300);
  };
}

async function law(slug, full){
  const n = shown, list = await get(`/api/lawbook/${slug}${full ? '?full' : ''}`); if(n !== shown) return;
  const l = lawName(slug); let chapter = '';
  if(!list.length){ main.innerHTML = '<p>This law is not in the library.</p><p><a href="#">Back to the law book</a></p>'; return; }
  main.innerHTML = `<p class="crumbs"><a href="#">Law book</a> › ${esc(l.category || '')}</p><h1>${esc(l.abbr)}</h1><p>${esc(l.title || '')}</p>
    <div class="row"><a class="btn" href="${href(slug)}${full ? '' : '?full'}">${full ? 'Table of contents' : 'Read the whole law'}</a>${full ? '<button id="print">Print / PDF</button>' : ''}
    <a class="btn" href="https://www.gesetze-im-internet.de/${slug}/" target="_blank" rel="noopener">Official page</a></div>
    ${lessonLinks(explained(slug))}<div class="lawlist">${list.map(s => { const head = s.chapter !== chapter ? `<h3>${esc(chapter = s.chapter)}</h3>` : '';
      return head + (full ? `<h4><a href="${href(slug, s.ref)}">${esc(s.ref)} ${esc(s.title)}</a></h4><div class="lawtext">${parts(s.text || '')}</div>` : `<a href="${href(slug, s.ref)}"><b>${esc(s.ref)}</b><span>${esc(s.title)}</span></a>`); }).join('')}</div>`;
  const p = main.querySelector('#print'); if(p) p.onclick = () => print();
}

async function paragraph(slug, ref){
  const n = shown, [s, list] = await Promise.all([get(`/api/laws/node?law=${slug}&ref=${encodeURIComponent(ref)}`), get('/api/lawbook/' + slug)]); if(n !== shown) return;
  const i = list.findIndex(x => x.id === s.id), l = lawName(slug), name = `${s.ref} ${s.law}`;
  const links = (title, to) => to && to.length ? `<h3>${title} (${to.length})</h3><div class="links">${to.map(x => `<a class="btn" href="${href(x.slug, x.ref)}">${esc(x.label)}</a>`).join('')}</div>` : '';
  main.innerHTML = `<p class="crumbs"><a href="#">Law book</a> › <a href="${href(slug)}">${esc(l.abbr)}</a></p><h1>${esc(name)}</h1><h2>${esc(s.title)}</h2>
    ${lessonLinks(explained(slug, s.ref))}<div class="lawtext">${parts(s.text)}</div>
    <div class="row">${i > 0 ? `<a class="btn" href="${href(slug, list[i - 1].ref)}">‹ ${esc(list[i - 1].ref)}</a>` : ''}${i >= 0 && i < list.length - 1 ? `<a class="btn" href="${href(slug, list[i + 1].ref)}">${esc(list[i + 1].ref)} ›</a>` : ''}</div>
    <section class="box"><h3>Ask the assistant about ${esc(name)}</h3><div class="row">${['Explain this in plain English', 'When does this apply to an employee?', 'How can I use this to pay less tax legally?'].map(t => `<button data-q>${t}</button>`).join('')}</div>
      <form><textarea rows="2" required placeholder="Your question, in any language" aria-label="Your question"></textarea><button class="ask" type="submit">Ask</button></form><div id="log" aria-live="polite"></div></section>
    ${links('Cites', s.cites)}${links('Cited by', s.citedBy)}`;
  const chat = [], id = Date.now().toString(36), form = main.querySelector('form'), box = main.querySelector('textarea'), btn = form.querySelector('button'), log = main.querySelector('#log');
  main.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { box.value = b.textContent; form.requestSubmit(); });
  form.onsubmit = async e => {
    e.preventDefault(); const q = box.value.trim(); if(!q || btn.disabled) return;
    box.value = ''; btn.disabled = true;
    const ans = document.createElement('div'), notes = document.createElement('div');
    log.insertAdjacentHTML('beforeend', `<p class="q">${esc(q)}</p>`); log.append(ans, notes); ans.textContent = 'Reading the law…';
    const warn = t => notes.insertAdjacentHTML('beforeend', `<p class="warn">${esc(t)}</p>`);
    chat.push({role: 'user', content: chat.length ? q : `About ${name} (${s.title}): ${q}`});
    let text = '';
    try{
      await advise({messages: chat, about: s.id}, m => {
        if(m.type === 'sources') notes.insertAdjacentHTML('afterbegin', `<p class="links">Read for this answer: ${(m.data || []).map(x => `<a class="btn" href="${href(x.slug, x.ref)}">${esc(x.ref)} ${esc(x.law)}</a>`).join('')}</p>`);
        else if(m.type === 'text'){ text += m.data; ans.innerHTML = safe(text); }
        else if(m.type === 'error'){ if(!text) ans.textContent = ''; warn(m.data); }
        else if(m.type === 'unverified') warn('Cited without the text in front of the AI, so check these: ' + m.data.join(', '));
      });
    }catch(err){ warn('No answer: ' + err.message); }
    if(text){ chat.push({role: 'assistant', content: text}); // kept with your saved chats
      await fetch('/api/chats/' + id, {method: 'PUT', headers: {'X-Course': '1'}, body: JSON.stringify({messages: chat})}); }
    else chat.pop();
    btn.disabled = false;
  };
}

async function render(){
  shown++;
  const [path, opt] = location.hash.slice(1).split('?'), [slug, ref] = path.split('/');
  try{
    await base();
    if(!slug) home(); else if(ref) await paragraph(slug, decodeURIComponent(ref)); else await law(slug, opt === 'full');
    scrollTo(0, 0);
  }catch(e){ main.innerHTML = `<p class="warn">${esc(e.message)}</p><p><a href="#">Back to the law book</a></p>`; }
}
addEventListener('hashchange', render);
render();
}
