{
const $ = s => document.querySelector(s);
const cell = (content, cls) => { const td = document.createElement('td'); if(cls) td.className = cls; td.append(content); return td; };
const day = b => b && b.length >= 8 ? `${b.slice(0,4)}-${b.slice(4,6)}-${b.slice(6,8)}` : '';
fetch('/api/laws/sources').then(r => r.json()).then(({laws, failed}) => {
  const draw = () => {
    const q = $('#find').value.toLowerCase(), list = (laws || []).filter(l => (l.abbr + ' ' + l.title).toLowerCase().includes(q));
    $('#count').textContent = laws ? `${list.length} of ${laws.length} laws` : 'No laws imported yet: open the Advisor and press Update laws.';
    $('tbody').replaceChildren(...list.map(l => { const tr = document.createElement('tr'), a = document.createElement('a');
      a.href = l.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = `${l.abbr}: ${l.title}`;
      tr.append(cell(a), cell(day(l.built)), cell(l.fetched, 'n')); return tr; }));
  };
  $('#find').oninput = draw; draw();
  if(failed && failed.length){ const h = document.createElement('p'); h.textContent = `Not imported at the last update (${failed.length}): ${failed.join('; ')}`; $('#failed').append(h); }
});
}
