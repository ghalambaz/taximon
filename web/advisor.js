{
const $ = s => document.querySelector(s);
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text) e.textContent = text; return e; };
const post = (url, body) => fetch(url, {method:'POST', headers:{'X-Course':'1', 'Content-Type':'application/json'}, body});
let chat = [], id = '';

/* saved chats: kept on this computer, opened again with ?chat=… */
async function chatList(){
  const list = await (await fetch('/api/chats')).json();
  $('#chatlist').replaceChildren(...list.map(c => {
    const row = el('div', 'it'), open = el('button', '', 'Open'), del = el('button', '', 'Delete'), name = el('div', 'tl');
    name.append(el('b', '', c.title), el('small', '', c.updated));
    open.onclick = () => openChat(c.id);
    del.onclick = async () => { if(!del.dataset.sure){ del.dataset.sure = 1; del.textContent = 'Click again'; return; }
      await fetch('/api/chats/' + c.id, {method:'DELETE', headers:{'X-Course':'1'}}); if(c.id === id) reset(); chatList(); };
    row.append(name, open, del); return row; }));
  if(!list.length) $('#chatlist').append(el('p', 'note', 'Your chats are saved here.'));
}
function reset(){ chat = []; id = ''; $('#log').replaceChildren(); history.replaceState(null, '', location.pathname); }
async function openChat(n){
  const r = await fetch('/api/chats/' + n); if(!r.ok) return;
  const c = await r.json(); reset(); id = c.id; chat = c.messages; history.replaceState(null, '', '?chat=' + id);
  chat.forEach(m => { if(m.role === 'user') $('#log').append(el('p', 'q', m.content)); else { const d = el('div'); d.innerHTML = safe(m.content); $('#log').append(d); } });
  $('h1').scrollIntoView();
}
const safe = Shell.safe;
async function keep(){
  if(!id) id = Date.now().toString(36);
  const r = await fetch('/api/chats/' + id, {method:'PUT', headers:{'X-Course':'1', 'Content-Type':'application/json'}, body: JSON.stringify({messages: chat})});
  if(r.ok){ history.replaceState(null, '', '?chat=' + id); chatList(); }
}
let timer;

async function status(){
  const s = await (await fetch('/api/laws')).json(), t = s.stats;
  const age = t.updated ? Math.floor((Date.now() - new Date(t.updated)) / 864e5) : null;
  $('#status').textContent = s.updating ? `Updating laws: ${s.done} of ${s.total || '…'}`
    : (t.sections ? `${t.laws} laws, ${t.sections} paragraphs, ${t.edges} citation links, updated ${t.updated}${age > 31 ? ' (more than a month ago: update)' : ''}. ` : 'No laws yet: press Update laws. ')
      + (s.ai ? `AI: ${s.service}${s.model ? ', ' + s.model : ''}.` : 'No AI connected: you get search results only.') + (s.last ? ' ' + s.last + '.' : '');
  $('#where').textContent = !s.ai ? '' : s.local ? 'Your question stays on this computer.' : `Your question goes to ${s.service.startsWith('Claude Code') ? 'Anthropic through Claude Code' : s.service}.`;
  $('#update').disabled = s.updating;
  clearTimeout(timer); if(s.updating) timer = setTimeout(status, 1500);
}
$('#update').onclick = async () => { await post('/api/laws/update'); setTimeout(status, 300); };

/* one paragraph with its neighbours in the graph */
async function openNode(id){
  const n = await (await fetch('/api/laws/node?id=' + id)).json(), box = $('#node');
  const links = (title, list) => { const d = el('div', 'links'); d.append(el('h4', '', `${title} (${list ? list.length : 0})`));
    (list || []).forEach(l => { const b = el('button', '', l.label); b.onclick = () => openNode(l.id); d.append(b); }); return d; };
  box.replaceChildren(el('h3', '', `${n.ref} ${n.law} ${n.title}`), el('pre', 'law', n.text), links('Cites', n.cites), links('Cited by', n.citedBy));
  box.hidden = false; box.scrollIntoView({behavior:'smooth'});
}

/* the newest report, computed here, only when the box is ticked */
async function myNumbers(){
  const s = await (await fetch('/t/taximon/api/state')).json(), years = (s.notes || {}).years || {};
  const y = Object.keys(years).filter(k => years[k].built).sort().pop();
  return y ? window.Taximon.markdown(years[y], y) : '';
}

const asked = new URLSearchParams(location.search).get('q'); if(asked) $('textarea').value = asked;
$('form').onsubmit = async e => {
  e.preventDefault();
  const box = $('textarea'), q = box.value.trim(), btn = $('button.ask'); if(!q) return;
  box.value = ''; btn.disabled = true;
  const srcs = el('div'), ans = el('div'), notes = el('div');
  $('#log').append(el('p', 'q', q), ans, notes, srcs);
  ans.textContent = 'Reading the law…';
  chat.push({role:'user', content:q});
  let text = '';
  const paint = () => { ans.innerHTML = safe(text); };
  const handle = m => {
    if(m.type === 'sources'){
      srcs.replaceChildren(el('h4', '', `Sources (${(m.data || []).length})`), ...(m.data || []).map(s => {
        const d = el('details'), graph = el('button', '', 'Show links'); graph.onclick = () => openNode(s.id);
        const read = el('a', '', ' Open in the law book'); read.href = `/laws.html#${s.slug}/${encodeURIComponent(s.ref)}`;
        d.append(el('summary', '', `${s.ref} ${s.law} ${s.title} · ${s.why}${s.truncated ? ' · shortened' : ''}`), el('pre', 'law', s.text), graph, read); return d; }));
    } else if(m.type === 'text'){ text += m.data; paint(); }
    else if(m.type === 'unverified') notes.append(el('p', 'warn', 'Cited without the text in front of the AI, so check these: ' + m.data.join(', ')));
    else if(m.type === 'error'){ if(!text) ans.textContent = ''; notes.append(el('p', 'warn', m.data)); }
  };
  try{
    const numbers = $('#mine').checked ? await myNumbers() : '';
    await Shell.advise({messages:chat, numbers}, handle);
  }catch(err){ notes.append(el('p', 'warn', 'No answer: ' + err.message)); }
  if(text){ chat.push({role:'assistant', content:text}); await keep(); } else chat.pop();
  btn.disabled = false;
};
$('#new').onclick = reset;
chatList();
const saved = new URLSearchParams(location.search).get('chat'); if(saved) openChat(saved);
status();
}
