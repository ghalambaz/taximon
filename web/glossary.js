/* Every German word Taximon explains, searchable: for the names on your own papers. */
{
const {esc, lang} = Shell, fa = lang === 'fa', main = document.querySelector('#page');
const L = (en, f) => fa ? f : en;
const GROUPS = {insurance:['Insurance','بیمه‌ها'], pension:['Pension','بازنشستگی'], work:['Work and payslip','کار و فیش حقوق'], home:['Home and bills','خانه و قبض‌ها'], money:['Bank and investments','بانک و سرمایه'], tax:['Taxes and the tax office','مالیات و اداره']};
Terms.then(rows => {
  main.innerHTML = `<h1>${L('German terms', 'واژه‌های آلمانی')}</h1><p class="mute">${L('Type a name from your contract or letter. German, English and Farsi words all work.', 'نامی را که در قرارداد یا نامه‌تان آمده بنویسید؛ آلمانی، انگلیسی و فارسی همه کار می‌کنند.')}</p>
    <input id="find" type="search" placeholder="Haftpflicht, Hausrat, BU …" aria-label="${L('Search terms', 'جست‌وجوی واژه')}"><div id="list"></div>`;
  const draw = () => {
    const q = main.querySelector('#find').value.trim().toLowerCase(), hit = rows.filter(r => r.slice(0, 5).join(' ').toLowerCase().includes(q));
    main.querySelector('#list').innerHTML = Object.entries(GROUPS).map(([id, name]) => {
      const list = hit.filter(r => (r[5] || 'tax') === id).sort((a, z) => a[0].localeCompare(z[0], 'de'));
      return list.length ? `<h2>${L(...name)}</h2><dl>${list.map(r => `<dt lang="de" dir="ltr">${esc(r[0])}</dt><dd><span lang="en" dir="ltr">${esc(r[2])}</span>${fa ? `<span>${esc(r[3])}</span>` : ''}<span class="mute" lang="de" dir="ltr">${esc(r[1])}</span></dd>`).join('')}</dl>` : '';
    }).join('') || `<p class="mute">${L('Not in the list yet. Ask the Advisor about it.', 'در فهرست نیست. از مشاور بپرسید.')}</p>`;
  };
  main.querySelector('#find').oninput = draw; draw();
});
}
