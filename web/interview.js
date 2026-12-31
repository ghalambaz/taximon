/* The guided tax interview. One list of pages and questions; answers decide which pages show.
   Answers are saved per year in the same place as the report in the book (notes.years[year]). */
{
const T = window.Taximon, main = document.querySelector('#page');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const eur = v => (v < 0 ? '−' : '') + '€' + Math.abs(Math.round(v)).toLocaleString('en-US');

/* question: [key, label, help, type, options or show] ; type: money (default), num, yes, choice */
const q = (key, label, help = '', type = 'money', extra, show) => ({key, label, help, type, options: type === 'choice' ? extra : null, show: type === 'choice' ? show : extra});
const married = d => d.status === 'married';
const GDB = [['', 'None'], ...[20,30,40,50,60,70,80,90,100].map(v => [String(v), 'GdB ' + v]), ['h', 'Helpless, blind or deafblind']];

/* form = the ELSTER form where the answer goes; when = shown only if true; ask = starting question */
const PAGES = [
  {title:'About you', form:'Hauptvordruck (ESt 1 A)', qs:[
    q('status','How are you taxed this year?','Married couples can file jointly (Zusammenveranlagung).','choice',[['single','Single, divorced or separated'],['married','Married, filing together']]),
    q('church','Church tax (Kirchensteuer)','Only if you are a member of a church that collects it.','choice',[['0','No'],['8','Yes, 8% (Bavaria, Baden-Württemberg)'],['9','Yes, 9% (other states)']]),
    q('kids','Children you get Kindergeld for','','num'),
    q('alone','You live alone with your child (single parent)','Relief under § 24b EStG.','yes', d => !married(d) && +d.kids > 0)]},
  {title:'What applies to you?', form:'', intro:'Tick what applies. Only the matching pages will be shown.', qs:[
    q('has_job','I was employed (got a salary)','','yes'), q('has_home','I worked from home on some days','','yes'),
    q('has_trips','I had business trips','','yes', d => d.has_job), q('has_second','I kept a second home because of work','doppelte Haushaltsführung','yes', d => d.has_job),
    q('has_replace','I received Elterngeld, unemployment, sick or short-time money','','yes'),
    q('has_capital','I had interest, dividends, funds or sold shares','','yes'), q('has_sales','I sold crypto, gold or other private things at a gain','','yes'),
    q('has_side','I earned money on the side (training, volunteering, freelance)','','yes'), q('has_rent','I rented out property','','yes'),
    q('has_health','I had medical costs, a disability or cared for someone','','yes'), q('has_support','I paid maintenance or supported a relative','','yes'),
    q('has_pension','I received a pension','','yes'), q('has_foreign','I had income from abroad or lived abroad part of the year','','yes'),
    q('has_energy','I did energy renovation on my own home','','yes'), q('has_loss','I have a loss carried over from an earlier year','','yes')]},
  {title:'Your salary', form:'Anlage N', when: d => d.has_job, intro:'Copy the numbers from your Lohnsteuerbescheinigung. With two employers, add them up.', qs:[
    q('gross','Line 3: gross salary'), q('lst','Line 4: wage tax'), q('soliPaid','Line 5: solidarity surcharge'), q('churchPaid','Line 6: church tax'),
    q('travelMoney','Line 17: tax-free or flat-taxed travel money from the employer')]},
  {title:'Your partner: salary', form:'Anlage N (partner)', when: married, intro:'Your partner’s own wage statement. Leave everything empty if your partner had no salary. If you typed both people’s amounts together on your own pages earlier, do not type them again here.', qs:[
    q('pGross','Line 3: gross salary'), q('pLst','Line 4: wage tax'), q('pSoli','Line 5: solidarity surcharge'), q('pChurch','Line 6: church tax'),
    q('pTravelMoney','Line 17: travel money from the employer'),
    q('pPension','Line 23: pension insurance share'), q('pHealth','Line 25: health insurance'), q('pCare','Line 26: care insurance'), q('pUnemp','Line 27: unemployment insurance'),
    q('pReplacement','Elterngeld, unemployment money, sick or short-time money')]},
  {title:'Your partner: job costs', form:'Anlage N (partner)', when: married, qs:[
    q('pKm','Distance to work, one way (km)','','num'), q('pOfficeDays','Days at the workplace','','num'), q('pHomeDays','Days worked only at home','€6 a day, at most 210 days.','num'),
    q('pEquipment','Work equipment'), q('pPhone','Phone and internet bills for the year','20% counts, at most €240.'),
    q('pTraining','Courses, books, job applications'), q('pMoving','Move because of work'), q('pUnion','Union or association fees'), q('pAccount','Add the €16 bank account fee','','yes'),
    q('pOther','Other job costs'), q('pCosts','Further job costs as one total','Anything not asked above.'),
    q('pDays24','Business trips: full days away','€28 each.','num'), q('pDaysPart','Business trips: part days','€14 each.','num'), q('pBizKm','Own car on business (km)','','num'), q('pTripPaid','Paid back by the employer'),
    q('pDhRent','Second home: monthly cost','At most €1,000.'), q('pDhMonths','Second home: months','','num'), q('pDhKm','Second home: distance to main home (km)','','num'), q('pDhTrips','Trips home','','num'),
    q('pTrainerPay','Trainer or carer pay for a club or charity'), q('pVolunteerPay','Other volunteer allowance')]},
  {title:'Insurance from your payslip', form:'Anlage Vorsorgeaufwand', when: d => d.has_job, intro:'Leave empty and they are estimated.', qs:[
    q('pension','Line 23: your pension insurance share'), q('health','Line 25: health insurance'), q('care','Line 26: care insurance'), q('unemp','Line 27: unemployment insurance')]},
  {title:'Way to work', form:'Anlage N', when: d => d.has_job, qs:[
    q('km','Distance to your workplace, one way (km)','Shortest road, whole kilometres. Any transport.','num'),
    q('officeDays','Days you went to work','Without holidays, sick days and home-office days.','num')]},
  {title:'Working from home', form:'Anlage N', when: d => d.has_home, qs:[
    q('homeDays','Days you worked only at home','€6 a day, at most 210 days.','num')]},
  {title:'Things you bought for work', form:'Anlage N', when: d => d.has_job, qs:[
    q('equipment','Work equipment: laptop, monitor, desk, chair, tools, work clothes','Only your work share.'),
    q('phone','Phone and internet bills for the year','20% counts, at most €240.'),
    q('training','Courses, books, exam fees, job applications'), q('moving','Costs of a move because of work'),
    q('union','Union or professional association fees'), q('account','Add the €16 bank account fee','','yes'),
    q('other','Other job costs','Legal protection for work disputes, tax advice for Anlage N.')]},
  {title:'Business trips', form:'Anlage N', when: d => d.has_job && d.has_trips, qs:[
    q('days24','Full days away (24 hours)','€28 each, § 9 (4a) EStG.','num'), q('daysPart','Arrival, departure or days over 8 hours','€14 each.','num'),
    q('bizKm','Kilometres driven with your own car on business','€0.30 each.','num'), q('tripPaid','What your employer paid back for these trips')]},
  {title:'Second home for work', form:'Anlage N, doppelte Haushaltsführung', when: d => d.has_job && d.has_second, qs:[
    q('dhRent','Monthly cost of the second home','At most €1,000 a month in Germany.'), q('dhMonths','Months','','num'),
    q('dhKm','Distance to your main home, one way (km)','','num'), q('dhTrips','Trips home','At most one a week counts.','num')]},
  {title:'Replacement income', form:'Anlage N / Hauptvordruck', when: d => d.has_replace, qs:[
    q('replacement','Elterngeld, unemployment money, sick pay, Kurzarbeit money','Tax-free, but raises the rate on your other income.')]},
  {title:'Provisions for old age and insurance', form:'Anlage Vorsorgeaufwand, Anlage AV', qs:[
    q('ruerup','Rürup (Basisrente) contributions'), q('insurance','Liability, accident, disability and other insurances'),
    q('has_riester','I pay into a Riester contract','Not calculated here; fill Anlage AV.','yes')]},
  {title:'Donations and education', form:'Anlage Sonderausgaben', qs:[
    q('donations','Donations to recognised charities'), q('party','Donations and fees to political parties'),
    q('ownEducation','Your first degree or first vocational training','Up to €6,000. A second degree belongs under job costs.')]},
  {title:'Your children', form:'Anlage Kind', when: d => +d.kids > 0, qs:[
    q('childcare','Childcare fees (Kita, after-school care, babysitter)','80% counts, up to €4,800 per child.'),
    q('schoolFees','Private school fees without meals and boarding','30% counts, up to €5,000 per child.'),
    q('kidsAway','Adult children in education living away from home','€1,200 each.','num')]},
  {title:'Home and household', form:'Anlage Haushaltsnahe Aufwendungen', qs:[
    q('household','Household services: labour share','Cleaning, gardening, caretaker. Also from your service charge bill.'),
    q('craftsmen','Craftsmen: labour share','Paid by bank transfer, with an invoice.'), q('minijob','Household helper on a Minijob')]},
  {title:'Health, disability and care', form:'Anlage Außergewöhnliche Belastungen', when: d => d.has_health, qs:[
    q('medical','Medical costs you paid yourself','Minus what insurance paid back.'),
    q('gdb','Your degree of disability (Grad der Behinderung)','','choice',GDB), q('pGdb','Partner’s degree of disability','','choice',GDB, married),
    q('careLevel','Care level of a relative you care for yourself, unpaid','','choice',[['','I do not'],['2','Pflegegrad 2'],['3','Pflegegrad 3'],['4','Pflegegrad 4'],['5','Pflegegrad 5']]),
    q('survivor','I get survivor benefits from accident insurance or similar','Not the normal widow’s pension.','yes')]},
  {title:'Maintenance and support', form:'Anlage Unterhalt, Anlage U', when: d => d.has_support, qs:[
    q('alimony','Maintenance to a divorced or separated spouse who agreed (Anlage U)','Up to €13,805. They must pay tax on it.'),
    q('support','Support for a relative you are legally bound to support','For example parents. Pay by bank transfer.'),
    q('supportedIncome','That person’s own income in the year','','money', d => +d.support > 0)]},
  {title:'Capital income', form:'Anlage KAP', when: d => d.has_capital, intro:'From the tax statements (Steuerbescheinigung) of your banks and brokers. Add all accounts together, for a couple both people. With a foreign broker or trading app no German tax is withheld, so you must declare it.', qs:[
    q('interest','Interest'), q('dividends','Dividends'), q('shares','Gains from selling shares'), q('funds','Income and gains from equity funds and ETFs (before the 30% exemption)'),
    q('shareLoss','Losses from selling shares this year','Type as a positive number. Only reduces share gains.'), q('fundLoss','Losses from equity funds this year','Type as a positive number.'), q('otherLoss','Other capital losses this year (bonds, derivatives, CFDs)','Type as a positive number.'),
    q('shareLossPrev','Share losses carried forward from earlier years','From the tax office’s loss notice (Verlustfeststellung).'), q('capLossPrev','Other capital losses carried forward'),
    q('foreignTax','Foreign tax you can credit','Only the creditable part, often up to 15% of a dividend under a treaty.'),
    q('capPaid','Tax already withheld: Kapitalertragsteuer, soli, church tax')]},
  {title:'Private sales', form:'Anlage SO', when: d => d.has_sales, intro:'Crypto, gold and other things sold within one year (property: ten years). Add up all your apps and exchanges. Each partner enters only what was sold in their own name, because each has an own €1,000 limit.', qs:[
    q('salesGain','Gains','Free only if gains minus losses stay under €1,000.'),
    q('salesLoss','Losses this year','Type as a positive number. Only reduces gains from private sales.'), q('salesLossPrev','Losses from private sales carried forward'),
    q('pSalesGain','Partner: gains','Your partner’s own €1,000 limit applies.','money', married), q('pSalesLoss','Partner: losses this year','','money', married), q('pSalesLossPrev','Partner: losses carried forward','','money', married)]},
  {title:'Losses from earlier years', form:'Verlustvortrag, § 10d EStG', when: d => d.has_loss, qs:[
    q('lossPrev','Loss carried forward from business, rent or employment','From the loss notice (Verlustfeststellungsbescheid). Capital and private-sale losses go on their own pages.')]},
  {title:'Side income', form:'Anlage S, G, SO, EÜR', when: d => d.has_side, qs:[
    q('trainerPay','Pay as trainer, instructor or carer for a club or charity','Tax-free up to the yearly limit.'),
    q('volunteerPay','Other volunteer allowance (Ehrenamtspauschale)'),
    q('sideProfit','Freelance or business profit (income minus costs)','Type a minus for a loss. Trade tax and VAT are not calculated.'),
    q('otherIncome','Occasional income, for example one-off brokerage or renting out your things','Free if under €256.')]},
  {title:'Rented property', form:'Anlage V', when: d => d.has_rent, qs:[
    q('rentIncome','Rent received, with service charges'), q('rentCosts','Costs: interest, repairs, service charges, depreciation (AfA)')]},
  {title:'Your documents', form:'Keep them; the office may ask.', qs: T.DOCS.map(x => q('doc_' + x[0], x[1], '', 'yes'))}
];
/* things this calculator cannot do; they are listed in the result */
const NOT_COVERED = [['has_pension','Pensions (Anlage R)'],['has_foreign','Foreign income and part-year residence (Anlage AUS, N-AUS)'],['has_energy','Energy renovation, § 35c EStG (Anlage Energetische Maßnahmen)'],['has_riester','Riester (Anlage AV)']];

let state, notes, year, d, at = 0, timer, touched = false;
const visible = () => PAGES.filter(p => !p.when || p.when(d));
const shown = p => p.qs.filter(x => !x.show || x.show(d));
/* only answers whose page and question are visible count, so an unticked topic does not linger */
function answers(){
  const hidden = new Set();
  PAGES.forEach(p => p.qs.forEach(x => { if((p.when && !p.when(d)) || (x.show && !x.show(d))) hidden.add(x.key); }));
  return Object.fromEntries(Object.entries(d).filter(([k]) => !hidden.has(k)));
}

async function getState(){
  const r = await fetch('/t/taximon/api/state'); if(!r.ok) throw new Error('status ' + r.status);
  const s = await r.json() || {}; s.done = s.done || {}; s.notes = s.notes || {}; s.notes.years = s.notes.years || {}; return s;
}
let saving = Promise.resolve();
function save(){
  clearTimeout(timer);
  timer = setTimeout(() => { saving = saving.then(async () => {
    const fresh = await getState(); // keep what the book saved meanwhile
    fresh.notes.years[year] = d; fresh.notes.reportYear = year;
    const r = await fetch('/t/taximon/api/state', {method:'PUT', headers:{'X-Course':'1'}, body: JSON.stringify(fresh)});
    if(!r.ok) throw new Error('status ' + r.status);
  }).catch(e => { document.querySelector('.live').textContent = 'Not saved: ' + e.message; }); }, 300);
}

function load(y){
  year = y; d = notes.years[y] = notes.years[y] || {status:'single', church:'0'};
  // answers typed in the short form switch their pages on
  const from = {has_job:['gross'], has_home:['homeDays'], has_health:['medical'], has_replace:['replacement']};
  for(const [k, keys] of Object.entries(from)) if(d[k] === undefined && keys.some(x => d[x])) d[k] = true;
  if(d.has_job === undefined) d.has_job = true;
  at = +localStorage.getItem('taximon:page:' + y) || 0; touched = false; render();
}

const input = x => {
  const v = d[x.key] ?? '';
  const help = x.help ? `<small>${esc(x.help)}</small>` : '';
  const hint = window.Hints.of(x.key, year);
  if(x.type === 'yes') return `<div class="iv-q"><label><input type="checkbox" data-k="${x.key}" ${v ? 'checked' : ''}> ${esc(x.label)}</label>${help}${hint}</div>`;
  const field = x.type === 'choice' ? `<select data-k="${x.key}" id="f-${x.key}">${x.options.map(o => `<option value="${o[0]}" ${String(v) === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`
    : `<input type="text" inputmode="decimal" data-k="${x.key}" id="f-${x.key}" value="${esc(v)}" placeholder="${x.type === 'money' ? '€' : ''}">`;
  return `<div class="iv-q"><label for="f-${x.key}">${esc(x.label)}</label>${help}${field}${x.key === 'officeDays' || x.key === 'homeDays' ? `<p class="warn daycheck" role="status"></p>` : ''}${hint}</div>`;
};
const live = () => { const c = T.compute(answers(), year);
  return !c.gross && !c.due ? '' : c.refund == null ? `Tax for ${year}: ${eur(c.due)}` : `${c.refund >= 0 ? 'Refund' : 'To pay'} so far: ${eur(Math.abs(c.refund))}`; };

/* the calculator of one step: what its answers add, and what other numbers would do */
const NO_CALC = ['About you', 'What applies to you?', 'Your documents'];
const worth = c => c.refund == null ? -c.due : c.refund;
const signedEur = v => (v > 0 ? '+' : '') + eur(v);
const trialFields = p => shown(p).filter(x => x.type === 'money' || x.type === 'num');
const figure = (label, value) => `<div class="metric"><strong>${value}</strong><span>${label}</span></div>`;
function stepFigures(p){
  const a = answers(), now = T.compute(a, year), keys = new Set(p.qs.map(x => x.key));
  const without = T.compute(Object.fromEntries(Object.entries(a).filter(([k]) => !keys.has(k))), year);
  const total = figure(now.refund == null ? 'Tax for the year' : now.refund >= 0 ? 'Estimated refund now' : 'To pay now', eur(Math.abs(worth(now))));
  if(keys.has('gross')) return total + figure('Taxable income', eur(now.zve)) + figure('Income tax and surcharges', eur(now.due));
  return figure('This step changes your result by', signedEur(worth(now) - worth(without))) + figure('Taxable income changes by', signedEur(now.zve - without.zve)) + total;
}
function tried(p){
  const a = answers(), t = {...a}; let changed = false;
  main.querySelectorAll('[data-try]').forEach(i => { if(i.value.trim() !== String(a[i.dataset.try] ?? '')){ t[i.dataset.try] = i.value.trim(); changed = true; } });
  if(!changed) return 'Change a number to compare. Your answers stay as they are.';
  const before = T.compute(a, year), after = T.compute(t, year), diff = worth(after) - worth(before);
  return `${after.refund == null ? 'Tax' : after.refund >= 0 ? 'Refund' : 'To pay'} with these numbers: <b>${eur(Math.abs(worth(after)))}</b> (${diff ? signedEur(diff) + (diff > 0 ? ' better' : ' worse') : 'no change'}).`;
}
function calculator(p){
  if(NO_CALC.includes(p.title)) return '';
  const fields = trialFields(p);
  return `<section class="calc"><h3>Calculator for this step</h3><div class="metrics three">${stepFigures(p)}</div>
    ${d.has_riester && p.qs.some(x => x.key === 'has_riester') ? '<p class="mute">Riester is not calculated here.</p>' : ''}
    ${fields.length ? `<details><summary>What if? Try other numbers</summary><div class="trial">${fields.map(x => `<label>${esc(x.label)}<input type="text" inputmode="decimal" data-try="${x.key}" value="${esc(d[x.key] ?? '')}"></label>`).join('')}</div><p class="tryout" aria-live="polite">${'Change a number to compare. Your answers stay as they are.'}</p></details>` : ''}
    <p class="mute small">An estimate from this app's rules, not a promise from the tax office.</p></section>`;
}

/* what to type into ELSTER, per form */
const entries = () => visible().filter(p => p.form && !p.title.startsWith('Your documents')).map(p => ({p, list: shown(p).filter(x => d[x.key] && d[x.key] !== '0' && !x.key.startsWith('has_'))
  .map(x => [x.label, x.options ? (x.options.find(o => o[0] === String(d[x.key])) || [])[1] : x.type === 'yes' ? 'Yes' : d[x.key]])})).filter(e => e.list.length);
const gaps = () => NOT_COVERED.filter(n => d[n[0]]).map(n => n[1]);

function result(){
  const a = answers(), c = T.compute(a, year), g = gaps();
  return `<h2>Your result for ${year}</h2><p class="mute">${c.refund == null ? 'Tax for the year (type your wage tax to see the refund)' : c.refund >= 0 ? 'Estimated refund' : 'Estimated extra payment'}</p>
    <p class="big">${eur(c.refund == null ? c.due : Math.abs(c.refund))}</p><p>Your own deductions are worth <b>${eur(T.loot(a, year))}</b>.</p>
    ${g.length ? `<p class="warn"><b>Not in this estimate:</b> ${g.join('; ')}. The real result will differ. Ask the advisor or a Steuerberater.</p>` : ''}
    ${c.favourable ? '<p>Tick <b>Günstigerprüfung</b> on Anlage KAP: your normal rate is lower than the 25% flat tax.</p>' : ''}
    <table><tbody>${[['Income after job costs', c.total], ['Insurance and pension', c.vorsorge], ['Special expenses', c.special + c.moreSpecial], ['Medical, lump sums and support', c.extraordinary + c.lumps],
      ['Taxable income', c.zve], ['Home bonus', c.used35], ['Tax on capital income', c.capDue], ['Tax due', c.due], ['Already paid', c.paid]].map(r => `<tr><td>${r[0]}</td><td class="n">${eur(r[1])}</td></tr>`).join('')}</tbody></table>
    ${[['Earlier loss used this year', c.lossUsed], ['Loss left to carry forward', c.lossLeft], ['Share losses to carry forward', c.shareLossLeft], ['Other capital losses to carry forward', c.capLossLeft], ['Private-sale losses to carry forward', c.salesLossLeft]].filter(r => r[1] > 0).map((r, i) => `${i ? '' : '<h3>Losses</h3>'}<p>${r[0]}: <b>${eur(r[1])}</b></p>`).join('')}
    <h3>What to enter in ELSTER</h3>${entries().map(e => `<h4>${esc(e.p.form)}</h4><table><tbody>${e.list.map(r => `<tr><td>${esc(r[0])}</td><td class="n">${esc(r[1])}</td></tr>`).join('')}</tbody></table>`).join('') || '<p>Nothing typed yet.</p>'}
    <p><button id="dl">Download (.md)</button></p>`;
}
function download(){
  const g = gaps(), text = T.markdown(answers(), year) + '\n## What to enter in ELSTER\n' + entries().map(e => `\n### ${e.p.form}\n` + e.list.map(r => `- ${r[0]}: ${r[1]}`).join('\n')).join('\n')
    + (g.length ? '\n\n## Not in this estimate\n' + g.map(x => '- ' + x).join('\n') : '') + '\n';
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:'text/markdown'})); a.download = `tax-interview-${year}.md`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function render(){
  const pages = visible(); at = Math.min(at, pages.length);
  const p = pages[at];
  localStorage.setItem('taximon:page:' + year, at);
  d.pagesTotal = pages.length; d.pagesSeen = d.pagesSeen || [];
  if(touched && p && !d.pagesSeen.includes(p.title)){ d.pagesSeen.push(p.title); save(); }
  main.innerHTML = `<div class="iv-top"><label>Tax year <select id="year">${Object.keys(T.RULES).reverse().map(y => `<option ${+y === +year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
      <span class="mute">${p ? `Page ${at + 1} of ${pages.length}` : 'Result'}</span></div>
    <div class="iv-bar"><i style="width:${Math.round(100 * at / pages.length)}%"></i></div>
    <div class="iv-grid"><div class="card">
    ${p ? `<h2>${p.title}</h2>${p.form ? `<p class="mute">ELSTER: ${p.form}</p>` : ''}${p.intro ? `<p>${p.intro}</p>` : ''}${window.Hints.page(p.title)}${shown(p).map(input).join('')}${calculator(p)}
      <p><a href="/advisor.html?q=${encodeURIComponent(`Tax year ${year}, topic "${p.title}": what can I deduct or must I declare, and under which conditions?`)}">Ask the advisor about this page</a></p>` : result()}
    <div class="iv-nav">${at ? '<button data-go="' + (at - 1) + '">Back</button>' : ''}${p ? '<button class="ask" data-go="' + (at + 1) + '">Next</button>' : ''}<span class="mute live" aria-live="polite">${live()}</span></div></div>
    <aside class="card"><h3>In this return</h3><div class="iv-steps">${[...pages.map(x => x.title), 'Result'].map((t, i) => `<button data-go="${i}" ${i === at ? 'aria-current="step"' : ''}>${t}</button>`).join('')}</div></aside></div>`;
  const daycheck = () => main.querySelectorAll('.daycheck').forEach(e => { e.textContent = window.Hints.check(answers(), year); e.hidden = !e.textContent; });
  daycheck();
  main.querySelectorAll('[data-try]').forEach(i => i.oninput = () => main.querySelector('.tryout').innerHTML = tried(p));
  main.querySelector('#year').onchange = e => load(+e.target.value);
  main.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { touched = true; const from = pages[at]; if(from && !d.pagesSeen.includes(from.title)){ d.pagesSeen.push(from.title); save(); } at = +b.dataset.go; render(); scrollTo(0, 0); });
  main.querySelectorAll('[data-k]').forEach(i => i.oninput = i.onchange = () => {
    d[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value.trim();
    d.built = !!(+String(answers().gross).replace(',', '.') > 0);
    save();
    main.querySelector('.live').textContent = live();
    window.Shell.showReturn(notes.years);
    daycheck();
    const box = main.querySelector('.calc .metrics'); if(box) box.innerHTML = stepFigures(p);
    const own = main.querySelector(`[data-try="${i.dataset.k}"]`); if(own){ own.value = i.value.trim(); main.querySelector('.tryout').innerHTML = tried(p); }
    // a tick or a choice can add or remove questions and pages
    if(i.type === 'checkbox' || i.tagName === 'SELECT'){ const key = i.dataset.k; render(); main.querySelector(`[data-k="${key}"]`)?.focus(); }
  });
  const dl = main.querySelector('#dl'); if(dl) dl.onclick = download;
}

getState().then(s => { state = s; notes = s.notes; load(T.RULES[notes.reportYear] ? notes.reportYear : 2026); })
  .catch(e => { main.textContent = 'Could not load your data: ' + e.message; });
}
