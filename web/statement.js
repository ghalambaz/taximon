/* The yearly wage statement (Lohnsteuerbescheinigung) line by line, with an example, a calculator and a
   small "what does this benefit cost me" calculator. Numbers are saved per year as you type; a PDF can fill them in.
   The interview only gets them when you copy them over. */
{
const T = window.Taximon, {esc, lang} = Shell, fa = lang === 'fa', main = document.querySelector('#page');
const L = (en, f) => fa ? f : en;
const eur = v => (v < 0 ? '−' : '') + '€' + Math.abs(Math.round(v)).toLocaleString('en-US');
const num = v => { const x = parseFloat(String(v ?? '').replace(/\.(?=\d{3}\b)/g, '').replace(',', '.')); return isFinite(x) && x > 0 ? x : 0; };

/* [line, German words, English, Farsi, interview key, example] */
const LINES = [
  ['1', 'Bescheinigungszeitraum', 'The months this statement covers.', 'دوره‌ای که این گواهی پوشش می‌دهد.'],
  ['2', 'Zeiträume ohne Arbeitslohn, Großbuchstaben', '"U" counts interruptions of five days or more without pay (for example unpaid leave or long sickness). Letters such as S, M or F mark special cases, for example meals on work trips.', '«U» دفعه‌های قطع پنج‌روزه یا بیشترِ بدون حقوق را می‌شمارد. حروفی مانند S، M و F موارد ویژه‌اند.'],
  ['3', 'Bruttoarbeitslohn einschl. Sachbezüge', 'Your taxable gross pay, including taxable benefits in kind. It can differ from your contract salary.', 'حقوق ناخالص مشمول مالیات، همراه با مزایای غیرنقدی مشمول. ممکن است با حقوق قرارداد فرق کند.', 'gross', '55000'],
  ['4', 'Einbehaltene Lohnsteuer', 'Wage tax already paid for you. A refund comes out of this.', 'مالیات حقوقی که پیش‌تر پرداخت شده؛ استرداد از همین است.', 'lst', '9500'],
  ['5', 'Solidaritätszuschlag', 'Solidarity surcharge withheld. Zero for most people.', 'عوارض همبستگی کسرشده؛ برای بیشتر افراد صفر است.', 'soliPaid'],
  ['6', 'Kirchensteuer des Arbeitnehmers', 'Church tax withheld from you.', 'مالیات کلیسای کسرشده از شما.', 'churchPaid'],
  ['7', 'Kirchensteuer des Ehegatten', 'Church tax for a spouse of another church.', 'مالیات کلیسا برای همسرِ دارای کلیسای دیگر.'],
  ['8–9', 'Versorgungsbezüge', 'Company pension style payments that are already inside line 3 (8), or taxed at a reduced rate (9).', 'مستمری‌های کارفرمایی داخل سطر ۳ یا با نرخ کاهش‌یافته.'],
  ['10–14', 'Arbeitslohn für mehrere Jahre, Entschädigungen', 'Pay for several years or severance that may be taxed at a reduced rate, and the taxes on it. With these, check the result with an advisor.', 'دستمزد چندساله یا غرامت اخراج با امکان نرخ کاهش‌یافته و مالیات آن. در این حالت با مشاور بررسی کنید.'],
  ['15', 'Kurzarbeitergeld, Zuschüsse zum Mutterschaftsgeld, Aufstockungsbeträge', 'Tax-free pay replacement from your employer. It raises your tax rate, and filing is then usually required.', 'جایگزین معاف حقوق. نرخ مالیات را بالا می‌برد و معمولاً ارسال اظهارنامه لازم می‌شود.', 'replacement'],
  ['16', 'Steuerfreier Arbeitslohn (DBA, Auslandstätigkeit)', 'Pay that is tax-free because of work abroad. Not calculated here.', 'حقوق معاف به دلیل کار خارج. اینجا حساب نمی‌شود.'],
  ['17', 'Steuerfreie Fahrtleistungen', 'Tax-free travel money, such as a job ticket. It is subtracted from your commute allowance.', 'کمک رفت‌وآمد معاف مانند بلیت شغلی. از هزینه‌ی رفت‌وآمد کم می‌شود.', 'travel17', '756'],
  ['18', 'Pauschal besteuerte Fahrtleistungen', 'Travel money the employer taxed at a flat rate. It is also subtracted from the commute allowance.', 'کمک رفت‌وآمدی که کارفرما مالیات مقطوعش را داده؛ آن هم کم می‌شود.', 'travel18'],
  ['19', 'Nicht ermäßigt besteuerte Entschädigungen', 'Severance and multi-year pay that was taxed normally; already inside line 3.', 'غرامت و دستمزد چندساله با مالیات عادی؛ داخل سطر ۳.'],
  ['20–21', 'Verpflegung, doppelte Haushaltsführung', 'Tax-free money for meals on work trips (20) and for a second home (21). Do not deduct the same costs again.', 'کمک معاف غذا در سفر کاری (۲۰) و خانه‌ی دوم (۲۱). همان هزینه را دوباره کم نکنید.'],
  ['22', 'Arbeitgeberanteil Rentenversicherung', 'Your employer’s pension contribution. It is not your money and you do not deduct it.', 'سهم کارفرما از بیمه‌ی بازنشستگی. پول شما نیست.'],
  ['23', 'Arbeitnehmeranteil Rentenversicherung', 'Your pension contribution. It reduces your taxable income.', 'سهم شما از بیمه‌ی بازنشستگی؛ درآمد مشمول را کم می‌کند.', 'pension', '5115'],
  ['24', 'Steuerfreie Zuschüsse Kranken- und Pflegeversicherung', 'The employer’s share of health and care insurance. Do not deduct it.', 'سهم کارفرما از بیمه‌ی درمان و مراقبت. آن را کم نکنید.'],
  ['25', 'Arbeitnehmerbeiträge Krankenversicherung', 'Your health insurance contribution. Mostly deductible.', 'حق بیمه‌ی درمان شما؛ بیشترش قابل کسر است.', 'health', '4700'],
  ['26', 'Arbeitnehmerbeiträge Pflegeversicherung', 'Your care insurance contribution. Deductible.', 'حق بیمه‌ی مراقبت شما؛ قابل کسر.', 'care', '1320'],
  ['27', 'Arbeitnehmerbeiträge Arbeitslosenversicherung', 'Your unemployment insurance contribution. It often has no effect because health insurance already fills the limit.', 'حق بیمه‌ی بیکاری؛ اغلب اثری ندارد چون سقف با درمان پر شده است.', 'unemp', '715'],
  ['28 …', 'Private Versicherung, weitere Angaben', 'Private health insurance figures, pension-type pay, foreign items and notes. The last lines differ between years, so compare the printed words.', 'بیمه‌ی خصوصی و اطلاعات دیگر. سطرهای پایانی بین سال‌ها فرق می‌کنند؛ عنوان چاپی را مقایسه کنید.']
];

let v = {}, year = 2026, all = {}, timer, message = '';
async function state(){
  const r = await fetch('/t/taximon/api/state'); if(!r.ok) throw new Error('status ' + r.status);
  const s = await r.json() || {}; s.done = s.done || {}; s.notes = s.notes || {}; s.notes.years = s.notes.years || {}; return s;
}
async function put(s){
  const r = await fetch('/t/taximon/api/state', {method:'PUT', headers:{'X-Course':'1'}, body: JSON.stringify(s)});
  if(!r.ok) throw new Error('status ' + r.status);
}
/* keep the typed rows for next time */
function save(){
  all[year] = v;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try{ const s = await state(); s.notes.statement = all; s.notes.statementYear = year; await put(s); }
    catch(e){ note('Not saved: ' + e.message); }
  }, 300);
}
const note = t => { message = t; const e = main.querySelector('#copied'), u = main.querySelector('#read'); if(e) e.textContent = ''; if(u) u.textContent = t; };
async function upload(file){
  note(L('Reading…', 'در حال خواندن…'));
  try{
    const r = await fetch('/api/statement/pdf', {method:'POST', headers:{'X-Course':'1', 'Content-Type':'application/pdf'}, body: file});
    if(!r.ok) return note((await r.text()).trim());
    const found = await r.json(), n = Object.keys(found).length;
    if(!n) return note(L('No rows were recognised in this PDF. Type the numbers instead.', 'هیچ سطری شناخته نشد؛ عددها را دستی وارد کنید.'));
    v = found; save();
    message = L(`${n} rows filled from the file. Check every number against your paper before using them.`, `${n} سطر از فایل پر شد. پیش از استفاده همه را با برگه مقایسه کنید.`);
    render();
  }catch(e){ note(e.message); }
}
/* what the statement numbers mean to the tax rules */
const answers = () => { const a = {status:'single', church:'0'};
  for(const [k, x] of Object.entries(v)) if(num(x)) a[k] = String(num(x));
  const travel = num(v.travel17) + num(v.travel18); delete a.travel17; delete a.travel18; if(travel) a.travelMoney = String(travel);
  return a; };
function result(){
  const a = answers(), gross = num(a.gross);
  if(!gross) return `<p class="mute">${L('Type line 3, or press "Fill the example".', 'سطر ۳ را وارد کنید یا «پر کردن مثال» را بزنید.')}</p>`;
  const c = T.compute(a, year), social = ['pension', 'health', 'care', 'unemp'].reduce((s, k) => s + num(a[k]), 0), taxes = num(a.lst) + num(a.soliPaid) + num(a.churchPaid);
  const rows = [[L('Gross pay (line 3)', 'حقوق ناخالص (سطر ۳)'), gross], [L('Taxes withheld (lines 4–6)', 'مالیات کسرشده'), -taxes], [L('Your insurance shares (23, 25–27)', 'سهم بیمه‌ی شما'), -social],
    [L('What is left of the gross pay', 'آنچه از ناخالص می‌ماند'), gross - taxes - social], [L('Estimated taxable income', 'درآمد مشمول برآوردی'), c.zve], [L('Estimated tax for the year, with only the €1,230 allowance', 'مالیات برآوردی سال فقط با معافیت ۱٬۲۳۰ یورو'), c.due]];
  return `<table><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td class="n">${eur(r[1])}</td></tr>`).join('')}</tbody></table>
    ${c.refund == null ? '' : `<p class="big">${eur(Math.abs(c.refund))}</p><p>${c.refund >= 0 ? L('estimated refund before your own deductions', 'استرداد برآوردی پیش از کسورات شخصی شما') : L('estimated extra payment', 'پرداخت اضافه‌ی برآوردی')}</p>`}
    <p class="mute small">${L('For a single person without church tax. The interview handles your real situation.', 'برای فرد مجرد بدون مالیات کلیسا. پرسش‌نامه وضعیت واقعی شما را حساب می‌کند.')}</p>`;
}

/* benefits: what gets added to taxable pay each year */
const BENEFITS = [
  ['voucher', L('Voucher or goods (non-cash)', 'کوپن یا کالای غیرنقدی'), L('Value per month (€)', 'ارزش ماهانه'), m => m <= 50 ? 0 : 12 * m, L('Free up to €50 a month; above that the whole amount is taxed (§ 8 (2) EStG).', 'تا ماهی ۵۰ یورو معاف؛ بالاتر از آن کل مبلغ مشمول است.')],
  ['ticket', L('Deutschlandticket or job ticket on top of salary', 'بلیت حمل‌ونقل علاوه بر حقوق'), L('Value per month (€)', 'ارزش ماهانه'), () => 0, L('Tax-free (§ 3 no. 15 EStG), but it reduces your commute allowance.', 'معاف است، اما هزینه‌ی رفت‌وآمد قابل کسر را کم می‌کند.')],
  ['training', L('Training paid by the employer', 'آموزش به هزینه‌ی کارفرما'), L('Value per month (€)', 'ارزش ماهانه'), () => 0, L('Usually tax-free (§ 3 no. 19 EStG). You cannot also deduct what the employer paid.', 'معمولاً معاف است. آنچه کارفرما داده را نمی‌توانید کم کنید.')],
  ['car', L('Company car with a combustion engine', 'خودروی شرکتی بنزینی یا دیزلی'), L('List price when new (€)', 'قیمت فهرست هنگام نو بودن'), p => 12 * 0.01 * p, L('1% of the list price per month (§ 6 (1) no. 4 EStG), plus an extra amount for the way to work, not included here.', 'ماهی ۱٪ قیمت فهرست، به‌علاوه‌ی مبلغی برای رفت‌وآمد که اینجا نیامده.')],
  ['extra', L('Extra cash or taxable benefit', 'پول نقد یا مزیت مشمول'), L('Value per month (€)', 'ارزش ماهانه'), m => 12 * m, L('Fully taxed like salary.', 'مانند حقوق کاملاً مشمول است.')]
];
function benefit(){
  const b = BENEFITS.find(x => x[0] === main.querySelector('#btype').value), value = num(main.querySelector('#bvalue').value), pay = num(main.querySelector('#bgross').value);
  main.querySelector('#blabel').textContent = b[2];
  const add = b[3](value), base = pay ? T.compute({status:'single', gross:String(pay)}, year) : null;
  const more = base ? T.compute({status:'single', gross:String(pay + add)}, year).due - base.due : 0;
  main.querySelector('#bout').innerHTML = `${pay && value ? `<p>${L('Added to taxable pay per year', 'افزوده به درآمد مشمول در سال')}: <b>${eur(add)}</b><br>${L('Extra tax per year, about', 'مالیات اضافه‌ی سالانه، حدود')}: <b>${eur(more)}</b></p>` : ''}<p class="mute small">${b[4]} ${L('Social insurance contributions are not included.', 'حق بیمه‌های اجتماعی حساب نشده است.')}</p>`;
}

function render(){
  main.innerHTML = `<h1>${L('Your yearly wage statement', 'گواهی سالانه‌ی حقوق')}</h1>
    <p><span dir="ltr">Lohnsteuerbescheinigung</span> — ${L('the page with numbered rows your employer gives you after the year ends. Line numbers are those of the official printout; compare the German words, because forms can change.', 'برگه‌ی سطرهای شماره‌دار که کارفرما پس از پایان سال می‌دهد. شماره‌ها مطابق فرم رسمی‌اند؛ عنوان آلمانی را مقایسه کنید.')}</p>
    <p><a class="btn" href="/book.html#statement">${L('Read the chapter', 'خواندن فصل')}</a></p>
    <div class="row"><label>${L('Tax year', 'سال مالیاتی')} <select id="year">${Object.keys(T.RULES).reverse().map(y => `<option ${+y === year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
      <button id="example" ${Object.values(v).some(Boolean) ? 'disabled' : ''}>${L('Fill the example', 'پر کردن مثال')}</button><button id="clear">${L('Clear', 'پاک کردن')}</button></div>
    <div class="box"><label>${L('Upload your statement (PDF)', 'بارگذاری گواهی (PDF)')} <input type="file" id="pdf" accept="application/pdf"></label>
      <p class="mute small">${L('Read on this computer only and not stored. Scans and photos cannot be read yet.', 'فقط روی همین رایانه خوانده و ذخیره نمی‌شود. عکس و اسکن هنوز خوانده نمی‌شود.')}</p><p id="read" role="status">${esc(message)}</p></div>
    <div class="table"><table><thead><tr><th>${L('Line', 'سطر')}</th><th>${L('What it means', 'معنی')}</th><th>${L('Your amount', 'مبلغ شما')}</th></tr></thead><tbody>${LINES.map(([no, de, en, f, key]) =>
      `<tr><td dir="ltr">${no}</td><td><b dir="ltr" lang="de">${de}</b><br>${esc(L(en, f))}</td><td>${key ? `<input class="amount" type="text" inputmode="decimal" data-line="${key}" value="${esc(v[key] ?? '')}" aria-label="${no}">` : ''}</td></tr>`).join('')}</tbody></table></div>
    <section class="box"><h3>${L('Calculator', 'ماشین حساب')}</h3><div id="out">${result()}</div>
      <div class="row"><button class="main" id="copy">${L('Copy these numbers into my interview', 'انتقال این اعداد به پرسش‌نامه')}</button><span id="copied" role="status" class="mute"></span></div></section>
    <section class="box"><h3>${L('What does a benefit cost me?', 'یک مزیت چقدر برایم هزینه دارد؟')}</h3><div class="trial">
      <label>${L('Benefit', 'مزیت')}<select id="btype">${BENEFITS.map(b => `<option value="${b[0]}">${b[1]}</option>`).join('')}</select></label>
      <label><span id="blabel"></span><input id="bvalue" type="text" inputmode="decimal"></label>
      <label>${L('Your yearly gross salary (€)', 'حقوق ناخالص سالانه')}<input id="bgross" type="text" inputmode="decimal" value="${esc(v.gross ?? '')}"></label></div><div id="bout" aria-live="polite"></div>
      <p><a href="/book.html#benefits">${L('All benefits explained', 'توضیح همه‌ی مزایا')}</a></p></section>`;
  main.querySelector('#year').onchange = e => { all[year] = v; year = +e.target.value; v = all[year] || {}; message = ''; save(); render(); };
  main.querySelector('#pdf').onchange = e => e.target.files[0] && upload(e.target.files[0]);
  main.querySelector('#example').onclick = () => { v = Object.fromEntries(LINES.filter(l => l[5]).map(l => [l[4], l[5]])); message = L('Example numbers, not yours.', 'اعداد نمونه، نه اعداد شما.'); save(); render(); };
  main.querySelector('#clear').onclick = () => { v = {}; message = ''; save(); render(); };
  main.querySelectorAll('[data-line]').forEach(i => i.oninput = () => { v[i.dataset.line] = i.value.trim(); save(); main.querySelector('#out').innerHTML = result(); });
  main.querySelectorAll('#btype, #bvalue, #bgross').forEach(i => i.oninput = i.onchange = benefit);
  main.querySelector('#copy').onclick = copy;
  benefit();
}
/* only filled lines are written; other answers for that year stay */
async function copy(){
  const say = t => main.querySelector('#copied').textContent = t, a = answers();
  delete a.status; delete a.church;
  if(!a.gross) return say(L('Type line 3 first.', 'اول سطر ۳ را وارد کنید.'));
  try{
    const s = await state();
    s.notes.years[year] = {status:'single', church:'0', ...s.notes.years[year], ...a, has_job:true, built:true, ...(a.replacement ? {has_replace:true} : {})};
    s.notes.reportYear = year;
    await put(s);
    Shell.showReturn(s.notes.years);
    say(L(`Copied into ${year}. `, `به سال ${year} منتقل شد.`));
  }catch(e){ say('Not saved: ' + e.message); }
}
state().then(s => { all = s.notes.statement || {}; year = T.RULES[s.notes.statementYear] ? s.notes.statementYear : 2026; v = all[year] || {}; render(); })
  .catch(e => { main.textContent = 'Could not load your data: ' + e.message; });
}
