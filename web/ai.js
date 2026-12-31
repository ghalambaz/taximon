{
const $ = s => document.querySelector(s);
let data;
const current = () => data.services.find(s => s.id === $('#service').value);

async function models(s){
  $('#models').replaceChildren(); $('#modelinfo').textContent = 'Loading the list…';
  const r = await fetch('/api/ai/models?service=' + s.id);
  if(current().id !== s.id) return;
  if(!r.ok){ $('#modelinfo').textContent = 'No list yet: ' + await r.text(); return; }
  const list = await r.json() || [];
  $('#models').replaceChildren(...list.filter(Boolean).map(m => Object.assign(document.createElement('option'), {value: m})));
  $('#modelinfo').textContent = s.id === 'claude-code' ? 'Empty = Claude Code’s own default.' : list.length ? `${list.length} offered: type or pick one.` : 'The service lists no models.';
}
function show(){
  const s = current();
  $('#note').textContent = s.note;
  $('#baserow').hidden = !s.edit; $('#base').value = s.base;
  $('#keyrow').hidden = !s.takesKey; $('#key').value = ''; $('#removekey').checked = false;
  $('#keyinfo').textContent = s.savedKey ? 'A key is saved. Leave empty to keep it.' : s.envKey ? `Using ${s.env} from your environment.` : 'None saved.';
  $('#model').value = s.model;
  $('#state').textContent = s.ready ? (s.id === data.active ? 'In use.' : 'Ready.') : s.why;
  models(s);
}
function fill(d){
  data = d; const chosen = $('#service').value || d.active;
  $('#service').replaceChildren(...d.services.map(s => new Option(s.name, s.id)));
  $('#service').value = chosen; show();
}
$('#service').onchange = show;
$('form').onsubmit = async e => {
  e.preventDefault();
  const r = await fetch('/api/ai', {method: 'POST', headers: {'X-Course': '1', 'Content-Type': 'application/json'},
    body: JSON.stringify({service: $('#service').value, model: $('#model').value, key: $('#key').value, removeKey: $('#removekey').checked, base: $('#base').value})});
  if(!r.ok){ $('#state').textContent = 'Not saved: ' + await r.text(); return; }
  fill(await r.json());
};
fetch('/api/ai').then(r => r.json()).then(fill).catch(e => { $('#state').textContent = 'Could not load: ' + e.message; });
}
