/* The dashboard. Tax rules come from the track's widgets.js (window.Taximon), the frame from shell.js. */
{
const T = window.Taximon, {esc, pct} = window.Shell, main = document.querySelector('#page');
const eur = v => (v < 0 ? '−' : '') + '€' + Math.abs(Math.round(v)).toLocaleString('en-US');
const DEADLINES = [['2026-12-31','Voluntary return for 2022'],['2027-08-02','Return for 2026, if you must file'],['2027-12-31','Voluntary return for 2023'],
  ['2028-12-31','Voluntary return for 2024'],['2029-12-31','Voluntary return for 2025'],['2030-12-31','Voluntary return for 2026']];
const date = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', {day:'numeric', month:'long', year:'numeric'});
let state, track;

const download = y => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([T.markdown(state.notes.years[y], y)], {type:'text/markdown'})); a.download = `tax-report-${y}.md`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
const years = () => Object.keys(state.notes.years).filter(y => T.RULES[y]).sort().reverse();
function yearCards(){
  const cards = years().filter(y => state.notes.years[y].built).map(y => {
    const d = state.notes.years[y], c = T.compute(d, y), q = T.quests(d, y), open = q.filter(x => !x.done), seen = (d.pagesSeen || []).length, all = d.pagesTotal || 0;
    return `<div class="card"><h3>${y}</h3><span class="mute">${c.refund == null ? 'Tax for the year' : c.refund >= 0 ? 'Estimated refund' : 'Estimated extra payment'}</span>
      <span class="big">${eur(c.refund == null ? c.due : Math.abs(c.refund))}</span><span>Your deductions are worth <b>${eur(T.loot(d, y))}</b>. Quests ${q.length - open.length}/${q.length}.</span>
      ${all ? `<div class="prog"><i style="width:${pct(seen, all)}%"></i></div><small class="mute">Interview: ${Math.min(seen, all)} of ${all} pages seen</small>` : ''}
      ${open.length ? `<ul>${open.slice(0, 3).map(x => `<li>${esc(x.title)}</li>`).join('')}</ul>` : ''}<div class="row"><button data-md="${y}">Download report</button></div></div>`;
  }).join('');
  return `<div class="years">${cards || '<div class="card"><h3>No report yet</h3><p>Start the interview. It begins with your yearly salary statement.</p></div>'}</div>`;
}
const deadlines = () => { const today = new Date().toLocaleDateString('sv');
  return `<section class="sec"><h2>Deadlines</h2><div class="box"><table><tbody>${DEADLINES.filter(d => d[0] >= today).slice(0, 4).map(d => `<tr><td>${d[1]}</td><td class="n">${date(d[0])}</td></tr>`).join('')}</tbody></table></div></section>`; };
function parts(){
  return `<div class="cats">${track.parts.map(p => { const r = p.sections.filter(s => s.ready), d = r.reduce((a, s) => a + s.done, 0), t = r.reduce((a, s) => a + s.tasks, 0);
    return `<div class="cat"><div class="ch"><span class="L">${esc(p.letter)}</span><div><h3>${esc(p.title)}</h3><small class="mute">${r.length ? `${r.filter(s => s.tasks && s.done >= s.tasks).length} of ${r.length} sections done` : 'coming later'}</small></div></div>
      ${r.length ? `<div class="pp"><div class="prog"><i style="width:${pct(d, t)}%"></i></div><span>${pct(d, t)}%</span></div>` : ''}
      <div class="slist">${p.sections.map(s => s.ready ? `<a href="/t/taximon/#${esc(s.id)}"><span class="st ${s.tasks && s.done >= s.tasks ? 'full' : s.done ? 'half' : ''}" style="--p:${pct(s.done, s.tasks)}">${s.tasks && s.done >= s.tasks ? '✓' : ''}</span><span>${esc(s.title)}</span><div class="prog"><i style="width:${pct(s.done, s.tasks)}%"></i></div><small>${s.done}/${s.tasks}</small></a>`
        : `<span class="s"><span class="st"></span><span>${esc(s.title)}</span><span></span><small>soon</small></span>`).join('')}</div></div>`; }).join('')}</div>`;
}
const next = () => { const r = track.parts.flatMap(p => p.sections.filter(s => s.ready).map(s => ({...s, part: p})));
  return r.find(s => s.id === track.last && s.done < s.tasks) || r.find(s => s.done < s.tasks); };

const VIEWS = {
  '': () => { const n = next(), built = years().filter(y => state.notes.years[y].built);
    return `<section class="hero"><div class="k">Your tax assistant</div><h1>${built.length ? 'Continue your ' + built[0] + ' return' : 'Find out what you get back'}</h1>
      <p>Answer the questions page by page; the estimate updates as you type.</p><a href="/interview.html"><button>${built.length ? 'Continue the interview' : 'Start the interview'}</button></a></section>
    <section class="sec"><h2>Your tax years <a href="#years">All</a></h2>${yearCards()}</section>
    ${n ? `<section class="sec"><h2>Continue learning <a href="#lessons">All lessons</a></h2><a class="stat" href="/t/taximon/#${esc(n.id)}"><span class="ic">${esc(n.part.letter)}</span><span><small>${n.done} of ${n.tasks} tasks done</small><b>${esc(n.title)}</b></span></a></section>` : ''}
    ${deadlines()}<p class="note">Estimates for learning, not tax or investment advice.</p>`; },
  years: () => `<section class="sec"><h2>Tax years <a href="/interview.html">Open the interview</a></h2>${yearCards()}</section><div class="row"><a class="btn" href="/t/taximon/#s09">Short form</a><button id="print">Print / PDF</button></div>${deadlines()}`,
  lessons: () => `<section class="sec"><h2>Lessons <a href="/t/taximon/">Open the book</a></h2>${parts()}</section>`,
  documents: () => `<section class="sec"><h2>Documents to collect</h2>${years().map(y => { const d = state.notes.years[y];
      return `<div class="box"><h3>${y} · ${T.DOCS.filter(x => d['doc_' + x[0]]).length} of ${T.DOCS.length}</h3>${T.DOCS.map(x => `<label><input type="checkbox" data-doc="${x[0]}" data-year="${y}" ${d['doc_' + x[0]] ? 'checked' : ''}> ${esc(x[1])}</label><br>`).join('')}</div>`; }).join('') || '<p class="note">Start the interview for a year, then its checklist appears here.</p>'}</section>`
};

function render(){
  main.innerHTML = (VIEWS[location.hash.slice(1)] || VIEWS[''])();
  main.querySelectorAll('[data-md]').forEach(b => b.onclick = () => download(b.dataset.md));
  const pr = main.querySelector('#print'); if(pr) pr.onclick = () => print();
  main.querySelectorAll('[data-doc]').forEach(c => c.onchange = async () => {
    const fresh = await read(); const y = fresh.notes.years[c.dataset.year]; y['doc_' + c.dataset.doc] = c.checked;
    const r = await fetch('/t/taximon/api/state', {method:'PUT', headers:{'X-Course':'1'}, body: JSON.stringify(fresh)});
    if(r.ok){ state = fresh; render(); } else c.checked = !c.checked;
  });
}
async function read(){
  const r = await fetch('/t/taximon/api/state'); if(!r.ok) throw new Error('status ' + r.status);
  const s = await r.json() || {}; s.done = s.done || {}; s.notes = s.notes || {}; s.notes.years = s.notes.years || {}; return s;
}
async function load(){ const [s, shell] = await Promise.all([read(), window.Shell.load]); state = s; track = shell.track; render(); }
const fail = e => { main.textContent = 'Could not load your data: ' + e.message; };
load().catch(fail);
addEventListener('hashchange', () => { if(state) render(); });
addEventListener('pageshow', e => { if(e.persisted) load().catch(fail); });
}
