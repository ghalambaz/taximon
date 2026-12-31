/* Taximon widgets. All money rules live in RULES: add a new tax year there.
   Everything the learner types stays in ctx.state.notes (icore: ~/.icore/progress/taximon.json). */
{
const W = window.Widgets = window.Widgets || {};

const RULES = {
  2025: { gf:12096, z2:17443, z3:68480, a:932.30, b:176.64, c:1015.13, d:10911.92, e:19246.67,
          soli:19950, km1:0.30, kmFar:0.38, unionExtra:false, pensionCap:29344, kfb:9600, kg:255,
          bbgP:96600, bbgH:66150, ehrenamt:840, uebung:3000, party:825, due:'31 July 2026 (passed: file now if you must file)', last:'31 December 2029' },
  2026: { gf:12348, z2:17799, z3:69878, a:914.51, b:173.10, c:1034.87, d:11135.63, e:19470.38,
          soli:20350, km1:0.38, kmFar:0.38, unionExtra:true, pensionCap:30826, kfb:9756, kg:259,
          bbgP:101400, bbgH:69750, ehrenamt:960, uebung:3300, party:1650, due:'2 August 2027', last:'31 December 2030' }
};
const LUMP = 1230;
/* § 33b EStG: disability lump sums by degree (GdB), care allowance by care level */
const GDB = {20:384, 30:620, 40:860, 50:1140, 60:1440, 70:1780, 80:2120, 90:2460, 100:2840, h:7400};
const CARE = {2:600, 3:1100, 4:1800, 5:1800};

const n = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) && x > 0 ? x : 0; };
const signed = v => { const x = parseFloat(String(v ?? '').replace(',', '.')); return isFinite(x) ? x : 0; };
const eur = v => (v < 0 ? '−' : '') + '€' + Math.abs(Math.round(v)).toLocaleString('en-US');
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* § 32a EStG: income tax on the taxable income (zvE) of one person */
function tariff(zve, year){
  const r = RULES[year], x = Math.floor(Math.max(0, zve));
  if(x <= r.gf) return 0;
  if(x <= r.z2){ const y = (x - r.gf) / 10000; return Math.floor((r.a*y + 1400) * y); }
  if(x <= r.z3){ const z = (x - r.z2) / 10000; return Math.floor((r.b*z + 2397) * z + r.c); }
  if(x <= 277825) return Math.floor(0.42*x - r.d);
  return Math.floor(0.45*x - r.e);
}
/* married couples: splitting. extra = tax-free replacement income (Progressionsvorbehalt) */
function incomeTax(zve, year, married, extra = 0){
  const k = married ? 2 : 1, x = Math.max(0, zve);
  if(!extra) return k * tariff(x / k, year);
  const all = x + extra; if(!all) return 0;
  return Math.floor(k * tariff(all / k, year) / all * x);
}
function soli(tax, year, married){
  const free = RULES[year].soli * (married ? 2 : 1);
  return tax <= free ? 0 : Math.min(0.055 * tax, 0.119 * (tax - free));
}
/* the part of medical costs you must carry yourself (§ 33 (3) EStG), step by step */
function ownShare(total, kids, married){
  const p = kids >= 3 ? [1,1,2] : kids >= 1 ? [2,3,4] : married ? [4,5,6] : [5,6,7];
  return (p[0]*Math.min(total, 15340) + p[1]*Math.max(0, Math.min(total, 51130) - 15340) + p[2]*Math.max(0, total - 51130)) / 100;
}
function commute(km, days, year){
  const r = RULES[year], k = Math.floor(n(km));
  return Math.round(n(days) * (Math.min(k, 20) * r.km1 + Math.max(0, k - 20) * r.kmFar) * 100) / 100;
}
function jobCosts(d, year){
  const items = [
    ['Commute', Math.max(0, commute(d.km, d.officeDays, year) - n(d.travelMoney))],
    ['Home office days', Math.min(n(d.homeDays), 210) * 6],
    ['Work equipment', n(d.equipment)],
    ['Phone and internet (20%, max €240)', Math.min(0.2 * n(d.phone), 240)],
    ['Training, books, job applications', n(d.training)],
    ['Move for the job', n(d.moving)],
    ['Meals on business trips, second home, other', n(d.other)],
    ['Bank account fee', d.account ? 16 : 0],
    ['Second home for work (max €1,000 a month)', Math.min(n(d.dhRent), 1000) * Math.min(n(d.dhMonths), 12)],
    ['Weekly trips home (second home)', commute(d.dhKm, d.dhTrips, year)],
    ['Business trips: meals and own car, minus repaid', Math.max(0, 28 * n(d.days24) + 14 * n(d.daysPart) + 0.30 * n(d.bizKm) - n(d.tripPaid))]
  ];
  if(!RULES[year].unionExtra) items.push(['Union dues', n(d.union)]);
  return {items, sum: items.reduce((s, i) => s + i[1], 0)};
}

/* answers of a topic that was unticked in the interview do not count */
const TOPICS = {has_home:['homeDays'], has_trips:['days24','daysPart','bizKm','tripPaid'], has_second:['dhRent','dhMonths','dhKm','dhTrips'], has_replace:['replacement'],
  has_capital:['interest','dividends','shares','funds','shareLoss','fundLoss','otherLoss','shareLossPrev','capLossPrev','foreignTax','capPaid'], has_sales:['salesGain','salesLoss','salesLossPrev','pSalesGain','pSalesLoss','pSalesLossPrev'], has_loss:['lossPrev'], has_side:['trainerPay','volunteerPay','sideProfit','otherIncome'], has_rent:['rentIncome','rentCosts'],
  has_health:['medical','gdb','pGdb','careLevel','survivor'], has_support:['alimony','support','supportedIncome']};
function counted(d){
  const x = {...d};
  for(const [topic, keys] of Object.entries(TOPICS)) if(x[topic] === false) keys.forEach(k => delete x[k]);
  return x;
}
/* a spouse has the same job questions under p-names: km -> pKm */
const pName = k => 'p' + k[0].toUpperCase() + k.slice(1);
const JOB_KEYS = ['km','officeDays','travelMoney','homeDays','equipment','phone','training','moving','other','account','union','dhRent','dhMonths','dhKm','dhTrips','days24','daysPart','bizKm','tripPaid'];
const spouse = d => Object.fromEntries(JOB_KEYS.map(k => [k, d[pName(k)]]));
function compute(d, year){
  d = counted(d);
  const r = RULES[year], married = d.status === 'married', kids = Math.floor(n(d.kids));
  const gross = n(d.gross), pGross = married ? n(d.pGross) : 0;
  const jc = jobCosts(d, year);
  const wk = gross ? Math.max(LUMP, jc.sum) : 0;
  const s = married ? d : {}, pjc = jobCosts(married ? spouse(d) : {}, year), pwk = pGross ? Math.max(LUMP, pjc.sum + n(d.pCosts)) : 0;
  const union = r.unionExtra ? n(d.union) + n(s.pUnion) : 0;
  const relief = d.status === 'single' && d.alone && kids ? 4260 + 240 * (kids - 1) : 0;
  /* income without wage tax */
  const trainer = Math.max(0, n(d.trainerPay) - r.uebung) + Math.max(0, n(s.pTrainerPay) - r.uebung), volunteer = Math.max(0, n(d.volunteerPay) - r.ehrenamt) + Math.max(0, n(s.pVolunteerPay) - r.ehrenamt);
  /* § 23 (3) EStG: losses only against private sales. Each spouse has an own limit: a year's gain under €1,000
     is free for that person. One spouse's loss reduces the other's taxed gain (tax office practice). */
  const years = [n(d.salesGain) - n(d.salesLoss), n(s.pSalesGain) - n(s.pSalesLoss)];
  const gains = years.reduce((a, v) => a + (v >= 1000 ? v : 0), 0), losses = years.reduce((a, v) => a + Math.max(0, -v), 0);
  const carried = n(d.salesLossPrev) + n(s.pSalesLossPrev), taxedSales = Math.max(0, gains - losses);
  const sales = Math.max(0, taxedSales - carried);
  const salesLossLeft = Math.max(0, losses - gains) + Math.max(0, carried - taxedSales);
  const small = n(d.otherIncome) >= 256 ? n(d.otherIncome) : 0;
  const rent = signed(d.rentIncome) - n(d.rentCosts);
  let side = trainer + volunteer + signed(d.sideProfit) + rent + sales + small;
  /* § 46 (3), (5) EStG: up to €410 of side income stays free for employees, phased out up to €820 */
  if((gross || pGross) && side > 0) side -= side <= 410 ? side : Math.max(0, 820 - side);
  const sum = gross - Math.min(wk, gross) - union + pGross - Math.min(pwk, pGross) - relief + side;
  const total = Math.max(0, sum);
  /* § 10d (2) EStG: a loss from earlier years comes off before the private deductions (first €1m in full) */
  const lossUsed = Math.min(n(d.lossPrev), total, 1000000), lossLeft = n(d.lossPrev) - lossUsed + Math.max(0, -sum);

  /* social insurance: line 23, 25, 26, 27 of the Lohnsteuerbescheinigung; estimated when empty.
     With the spouse's own lines filled in, each person is estimated separately. */
  const both = !!(n(s.pPension) || n(s.pHealth));
  const line = (key, rate, cap) => both ? (n(d[key]) || rate * Math.min(gross, cap)) + (n(d[pName(key)]) || rate * Math.min(pGross, cap))
    : n(d[key]) || rate * (Math.min(gross, cap) + Math.min(pGross, cap));
  const estimated = !n(d.pension) && !n(d.health) && !both;
  const pension = line('pension', 0.093, r.bbgP);
  const health = line('health', 0.0875, r.bbgH);
  const care = line('care', kids ? 0.018 : 0.024, r.bbgH);
  const unemp = line('unemp', 0.013, r.bbgP);
  const cap = r.pensionCap * (married ? 2 : 1);
  const oldAge = Math.max(0, Math.min(cap, 2 * pension + n(d.ruerup)) - pension);
  const basic = 0.96 * health + care, room = married && pGross ? 3800 : 1900;
  const vorsorge = oldAge + Math.max(basic, Math.min(room, health + care + unemp + n(d.insurance)));

  const donations = Math.min(n(d.donations), 0.2 * total);
  const childcare = Math.min(0.8 * n(d.childcare), 4800 * kids);
  const special = Math.max(married ? 72 : 36, donations + childcare + n(d.churchPaid) + n(s.pChurch));
  const education = Math.min(n(d.ownEducation), 6000);
  const school = Math.min(0.3 * n(d.schoolFees), 5000 * kids);
  const alimony = Math.min(n(d.alimony), 13805);
  const party = n(d.party), partyRed = Math.min(0.5 * party, r.party * (married ? 2 : 1));
  const partyExtra = Math.min(Math.max(0, party - 2 * partyRed), 2 * r.party * (married ? 2 : 1)); // § 10b (2)
  const moreSpecial = education + school + alimony + partyExtra;

  const med = n(d.medical), own = ownShare(total, kids, married), extraordinary = Math.max(0, med - own);
  const disability = (GDB[d.gdb] || 0) + (married ? GDB[d.pGdb] || 0 : 0);
  const caring = CARE[d.careLevel] || 0;
  const support = Math.max(0, Math.min(n(d.support), r.gf) - Math.max(0, n(d.supportedIncome) - 624));
  const kidsAway = 1200 * Math.min(n(d.kidsAway), kids);
  const lumps = disability + caring + (d.survivor ? 370 : 0) + support + kidsAway;
  const zve = Math.max(0, total - lossUsed - vorsorge - special - moreSpecial - extraordinary - lumps);

  const extra = n(d.replacement) + n(s.pReplacement);
  let tax = incomeTax(zve, year, married, extra), kfbUsed = false, clawback = 0, base = tax;
  if(kids){
    const share = married ? 1 : 0.5;
    const withKfb = incomeTax(zve - r.kfb * share * kids, year, married, extra);
    base = withKfb;
    if(tax - withKfb > r.kg * 12 * share * kids){ kfbUsed = true; clawback = r.kg * 12 * share * kids; tax = withKfb; }
  }
  const b35 = Math.min(0.2 * n(d.household), 4000) + Math.min(0.2 * n(d.craftsmen), 1200) + Math.min(0.2 * n(d.minijob), 510);
  const renting35 = Math.min(partyRed, tax);
  tax -= renting35;
  base = Math.max(0, base - renting35);
  const used35 = Math.min(b35, tax);
  const soliDue = soli(Math.max(0, base - used35), year, married);
  const rate = d.church ? n(d.church) / 100 : 0;
  const churchDue = rate * Math.max(0, base - used35);
  /* capital income: 25% flat tax, or your normal rate when that is cheaper (§ 32d (6) EStG) */
  const cap0 = capitalTax({...d, church: d.church});
  let capDue = cap0.tax, favourable = false;
  if(cap0.taxable){
    const t = incomeTax(zve + cap0.taxable, year, married, extra) - incomeTax(zve, year, married, extra);
    const asIncome = Math.max(0, t - cap0.credit) * (1 + rate + (t && base > r.soli * (married ? 2 : 1) ? 0.055 : 0));
    if(asIncome < capDue){ capDue = asIncome; favourable = true; }
  }
  const due = tax - used35 + clawback + soliDue + churchDue + capDue;
  const paid = n(d.lst) + n(d.soliPaid) + n(d.churchPaid) + n(d.capPaid) + n(s.pLst) + n(s.pSoli) + n(s.pChurch);
  return {year, gross, total, jc, wk, union, relief, vorsorge, special, extraordinary, own, zve, tax, used35, b35,
          soliDue, churchDue, clawback, kfbUsed, due, paid, side, moreSpecial, lumps, partyRed: renting35, capDue, favourable, refund: paid ? paid - due : null, estimated,
          lossUsed, lossLeft, salesLossLeft, shareLossLeft: cap0.shareLossLeft, capLossLeft: cap0.lossLeft};
}

/* what your own deductions are worth: the same year with only what the office does without you */
function loot(d, year){
  const bare = {...d};
  ['km','officeDays','homeDays','equipment','phone','training','moving','other','account','union','pCosts','ruerup','insurance',
   'donations','childcare','medical','household','craftsmen','minijob','travelMoney',
   ...JOB_KEYS.map(pName),'dhRent','dhMonths','dhKm','dhTrips','days24','daysPart','bizKm','tripPaid','ownEducation','schoolFees','alimony','party','gdb','pGdb','careLevel','survivor','support','kidsAway'].forEach(k => delete bare[k]);
  return Math.max(0, compute(bare, year).due - compute(d, year).due);
}
function quests(d, year){
  const c = compute(d, year), q = [];
  const add = (done, title, tip) => q.push({done: !!done, title, tip});
  add(c.jc.sum > LUMP, 'Beat the €1,230 job-cost line', 'You have ' + eur(c.jc.sum) + '. Count every office day, home day and work item.');
  add(n(d.officeDays) || n(d.homeDays), 'Count your work days', 'Commute days and home-office days are usually the biggest job costs.');
  add(n(d.equipment), 'Claim work equipment', 'Laptop, monitor, desk, chair, headset used for work.');
  add(n(d.donations), 'Give and deduct', 'Donations to recognised charities. Only if you want to give: it never pays for itself.');
  add(n(d.household) || n(d.craftsmen) || n(d.minijob), 'Use the 20% home bonus', 'Look at your Nebenkostenabrechnung (service charge bill): caretaker, cleaning, chimney sweep.');
  add(n(d.insurance), 'List your other insurances', 'Liability insurance and others. They often have no effect because health insurance fills the limit.');
  if(n(d.kids)) add(n(d.childcare), 'Childcare receipts', '80% of up to €6,000 per child. Pay by bank transfer, not cash.');
  if(n(d.medical)) add(c.extraordinary > 0, 'Cross your own medical limit', 'Your limit is ' + eur(c.own) + '. Put planned costs in one year.');
  return q;
}

/* monthly saving plus a yearly refund, compounded monthly */
function grow(monthly, refund, years, pct){
  const m = n(monthly) + n(refund) / 12, months = Math.round(n(years) * 12), r = Math.pow(1 + n(pct) / 100, 1/12) - 1;
  return {paid: m * months, value: r ? m * (Math.pow(1 + r, months) - 1) / r : m * months};
}
/* flat tax on capital income; church: 0, 8 or 9.
   § 20 (6) EStG: losses from selling shares only reduce gains from selling shares; other capital losses reduce any
   capital income; what is left is carried forward. Equity funds: 30% of gains and of losses is left out.
   § 32d (1), (5): creditable foreign tax reduces the German tax. */
function capitalTax(d){
  const free = d.status === 'married' ? 2000 : 1000;
  const shareNet = n(d.shares) - n(d.shareLoss) - n(d.shareLossPrev);
  const otherNet = n(d.interest) + n(d.dividends) + 0.7 * (n(d.funds) - n(d.fundLoss)) - n(d.otherLoss) - n(d.capLossPrev);
  const income = Math.max(0, shareNet) + otherNet;
  const taxable = Math.max(0, income - free);
  const k = n(d.church) / 100, credit = Math.min(n(d.foreignTax), taxable / 4), flat = Math.max(0, taxable - 4 * credit) / (4 + k);
  return {taxable, credit, tax: flat * (1.055 + k), freeLeft: Math.max(0, free - Math.max(0, income)),
    shareLossLeft: Math.max(0, -shareNet), lossLeft: Math.max(0, -income)};
}

const Core = {LUMP, grow, capitalTax, RULES, tariff, incomeTax, soli, ownShare, commute, jobCosts, compute, loot, quests};
window.Taximon = Core;

/* ---------- small UI helpers ---------- */
const done = (ctx, id) => !!ctx.state.done[ctx.L.id + ':' + id];
const win = (ctx, id, text) => { if(done(ctx, id)) ctx.save(); else ctx.gotOutput(text); };
const field = (key, label, val, hint) => `<label class="tx-f"><span>${label}${hint ? `<small>${hint}</small>` : ''}</span><input type="text" inputmode="decimal" data-k="${key}" value="${esc(val ?? '')}"></label>`;
const check = (key, label, val) => `<label class="tx-c"><input type="checkbox" data-k="${key}" ${val ? 'checked' : ''}> ${label}</label>`;
const select = (key, label, val, opts) => `<label class="tx-f"><span>${label}</span><select data-k="${key}">${opts.map(o => `<option value="${o[0]}" ${String(val) === String(o[0]) ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></label>`;
const bind = (el, store, onChange) => el.querySelectorAll('[data-k]').forEach(i => i.oninput = i.onchange = () => {
  store[i.dataset.k] = i.type === 'checkbox' ? i.checked : i.value; onChange(i.dataset.k); });
const row = (a, b, cls = '') => `<tr class="${cls}"><td>${a}</td><td class="tx-n">${b}</td></tr>`;
const YEARS = () => Object.keys(RULES).reverse().map(y => [y, y]);

if(typeof document !== 'undefined'){
  const css = document.createElement('style');
  css.textContent = `#termbtn{display:none}
  .tx-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px 16px;margin:10px 0}
  .tx-f{display:flex;flex-direction:column;justify-content:space-between;gap:4px;font-size:13.5px}.tx-f small{display:block;color:var(--mute)}
  .tx-f input,.tx-f select{width:100%;box-sizing:border-box}.tx-c{display:block;font-size:14px;margin:6px 0}
  .tx-big{font-size:34px;font-weight:700;margin:4px 0;font-variant-numeric:tabular-nums}.tx-n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .tx-btns{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}tr.tx-sum td{font-weight:700}.widget details.tx-g{margin:10px 0}
  .tx-ok{color:var(--ok)}.tx-no{color:var(--mute)}`;
  if(location.pathname.startsWith('/t/taximon')) css.textContent += `
  :root{--bg:light-dark(#f5f7f6,#101815);--panel:light-dark(#fff,#18221e);--soft:light-dark(#eef6f2,#1d2a24);--ink:light-dark(#17231f,#edf5f0);--mute:light-dark(#66756f,#a3b2aa);--line:light-dark(#e2e9e5,#304139);--steel:var(--line);
    --serif:system-ui,-apple-system,"Segoe UI",sans-serif;--sans:var(--serif);--r:16px;--read:760px;--shadow:0 10px 30px light-dark(#18362a0f,#0000002e)}
  main{font-size:16.5px}.widget .box,.box.fa{border-radius:16px;box-shadow:var(--shadow)}
  button.main{background:#16a374;border-color:#16a374;color:#fff}button.main:hover{background:#12905f}
  .content main{max-width:860px;margin:28px auto 80px;padding:clamp(22px,4.5vw,60px);background:var(--panel);border:1px solid var(--line);border-radius:22px;box-shadow:var(--shadow);line-height:1.8}
  .content main h1{margin-bottom:18px}.content main h2{margin:42px 0 14px}.content main p{margin:0 0 18px}.content main li{margin:8px 0}
  .content main table{margin:22px 0}.content main td,.content main th{padding:13px 12px}
  @media(max-width:700px){.content main{margin:12px 8px 60px;padding:20px 16px;border-radius:16px}}`;
  document.head.append(css);
  if(location.pathname.startsWith('/t/taximon')) document.head.append(Object.assign(document.createElement('script'), {src:'/terms.js'}));
}

/* ---------- hero: your level ---------- */
W['tax-map'] = (el, ctx) => {
  const xp = Object.keys(ctx.state.done).length * 100;
  const ranks = [[0,'Zettel Collector'],[400,'Receipt Ranger'],[900,'Deduction Hunter'],[1500,'Refund Wizard'],[2000,'Money Master']];
  const rank = ranks.filter(r => xp >= r[0]).pop(), next = ranks.find(r => r[0] > xp);
  const years = ctx.state.notes.years || {};
  el.innerHTML = `<div class="box"><p>Your rank</p><p class="tx-big">${rank[1]}</p><p>${xp} XP${next ? ` · ${next[0] - xp} XP to <b>${next[1]}</b>` : ' · top rank'}</p>
  ${Object.keys(years).sort().filter(y => years[y].built).map(y => { const c = compute(years[y], y); return `<p>${y}: ${c.refund == null ? 'tax ' + eur(c.due) : (c.refund >= 0 ? 'refund ' : 'to pay ') + eur(Math.abs(c.refund))} (estimate)</p>`; }).join('')}</div>`;
};

/* ---------- section 1: must I file? ---------- */
W['filing-check'] = (el, ctx) => {
  const s = ctx.state.notes.filing = ctx.state.notes.filing || {};
  const T = [['classes','We are married with tax classes 3/5, or 4 with factor'],['six','I had two jobs at the same time (tax class 6)'],
    ['side','Other income without wage tax over €410 (freelance side job, rent)'],['repl','Over €410 of Elterngeld, unemployment money, sick pay or Kurzarbeit money'],
    ['allow','I have a tax allowance (Freibetrag) registered for my payslip'],['asked','The Finanzamt sent me a letter asking for a return']];
  const draw = () => {
    const must = T.some(t => s[t[0]]);
    el.innerHTML = `<div class="box">${T.map(t => check(t[0], t[1], s[t[0]])).join('')}
    <p class="tx-big">${must ? 'You must file' : 'Filing is your choice'}</p><p>${must ? 'For 2026 the last day is 2 August 2027 (later with an advisor or Lohnsteuerhilfeverein).' : 'You have four years. For 2026 the last day is 31 December 2030. Filing usually brings money back.'}</p>
    <p class="run">This list has the common cases only (§ 46 EStG).</p><div class="tx-btns"><button class="main">Save my answer</button></div></div>`;
    bind(el, s, draw);
    el.querySelector('button').onclick = () => win(ctx, 'must', 'FILING CHECK DONE');
  };
  draw();
};

/* ---------- section 2: the tax curve ---------- */
W['tax-curve'] = (el, ctx) => {
  const s = ctx.state.notes.curve = ctx.state.notes.curve || {zve:45000, year:2026, status:'single'};
  el.innerHTML = `<div class="box"><div class="tx-grid">${select('year','Tax year',s.year,YEARS())}${select('status','Status',s.status,[['single','Single'],['married','Married, joint']])}
  <label class="tx-f"><span>Taxable income (zvE): <b class="v"></b></span><input type="range" min="0" max="200000" step="500" data-k="zve" value="${s.zve}"></label></div>
  <div class="out2"></div><div class="tx-btns"><button class="main">I found my marginal rate</button></div></div>`;
  const out = () => {
    const x = +s.zve, m = s.status === 'married', t = incomeTax(x, s.year, m), up = incomeTax(x + 100, s.year, m);
    el.querySelector('.v').textContent = eur(x);
    el.querySelector('.out2').innerHTML = `<table><tbody>${row('Income tax', eur(t))}${row('Solidarity surcharge', eur(soli(t, s.year, m)))}${row('Average rate (tax ÷ income)', (x ? 100*t/x : 0).toFixed(1) + '%')}
    ${row('Marginal rate (tax on your next euro)', (up - t).toFixed(0) + '%')}${row('€1,000 more deductions save about', eur(t - incomeTax(x - 1000, s.year, m)), 'tx-sum')}</tbody></table>`;
  };
  bind(el, s, out); out();
  el.querySelector('button').onclick = () => win(ctx, 'rate', 'MARGINAL RATE FOUND');
};

/* ---------- section 4: job costs ---------- */
const JOB_FIELDS = s => `${field('km','Home to work, one way (km)',s.km,'Shortest road route')}${field('officeDays','Days you went to work',s.officeDays,'About 220 for a full year, minus home days')}
  ${field('homeDays','Full home-office days',s.homeDays,'€6 a day, max 210 days')}${field('equipment','Work equipment (€)',s.equipment,'Work share only')}
  ${field('phone','Phone + internet bills for the year (€)',s.phone)}${field('training','Courses, books, applications (€)',s.training)}
  ${field('union','Union dues (€)',s.union)}${field('moving','Move because of the job (€)',s.moving)}${field('other','Other job costs (€)',s.other)}`;
W['job-costs'] = (el, ctx) => {
  const s = ctx.state.notes.jobs = ctx.state.notes.jobs || {year:2026};
  el.innerHTML = `<div class="box"><div class="tx-grid">${select('year','Tax year',s.year,YEARS())}${JOB_FIELDS(s)}</div>${check('account','I pay a bank account fee (€16)',s.account)}
  <div class="out2"></div><div class="tx-btns"><button class="main">Count my job costs</button></div></div>`;
  const out = () => {
    const j = jobCosts(s, s.year), all = j.sum + (RULES[s.year].unionExtra ? n(s.union) : 0), over = Math.max(0, j.sum - LUMP) + (RULES[s.year].unionExtra ? n(s.union) : 0);
    el.querySelector('.out2').innerHTML = `<p class="tx-big">${eur(all)}</p><div class="bars">
    <div class="row"><span>Free line</span><div class="bar"><span style="width:${Math.min(100, 100*LUMP/Math.max(all, LUMP))}%"></span></div><span class="v">${eur(LUMP)}</span></div>
    <div class="row you"><span>You</span><div class="bar"><span style="width:${Math.min(100, 100*all/Math.max(all, LUMP))}%"></span></div><span class="v">${eur(all)}</span></div></div>
    <p>${over ? `<b>${eur(over)}</b> counts beyond the free line. At a 35% marginal rate that is about <b>${eur(over*0.35)}</b> back.` : `You need ${eur(LUMP - j.sum)} more before this changes your tax.`}</p>`;
  };
  bind(el, s, out); out();
  el.querySelector('.main').onclick = () => win(ctx, 'count', 'JOB COSTS COUNTED');
};

/* ---------- section 7: boss fight, sort the receipts ---------- */
const BOXES = {w:'Job costs', s:'Special expenses', a:'Extraordinary burden', h:'20% home bonus', x:'Not deductible'};
const CARDS = [
  ['A second monitor for work','w'],['Donation to the Red Cross','s'],['Glasses you need to see','a'],['Window cleaner at your flat, paid by bank','h'],
  ['Your normal work suit','x'],['Train ticket to the office, counted by distance','w'],['Kindergarten fee','s'],['Painter’s labour in your flat','h'],
  ['Church tax','s'],['Dentist bill your insurance did not pay','a'],['Interest on the loan for your own home','x'],['A German course your job requires','w'],
  ['Rürup pension payments','s'],['Painter’s paint and wallpaper (material)','x']];
W['sorter'] = (el, ctx) => {
  let i = 0, ok = 0, last = '';
  const draw = () => {
    if(i >= CARDS.length){
      const pass = ok >= 12;
      el.innerHTML = `<div class="box"><p>${last}</p><p class="tx-big">${ok} / ${CARDS.length}</p><p>${pass ? '🏆 Boss defeated.' : 'You need 12 to defeat the boss.'}</p><div class="tx-btns"><button class="again">Play again</button>${pass ? '<button class="main claim">Claim the trophy</button>' : ''}</div></div>`;
      el.querySelector('.again').onclick = () => { i = ok = 0; last = ''; draw(); };
      const c = el.querySelector('.claim'); if(c) c.onclick = () => win(ctx, 'boss', 'BOSS DEFEATED');
      return;
    }
    el.innerHTML = `<div class="box"><p>${last || 'Where does each receipt go?'}</p><p class="run">Card ${i+1} of ${CARDS.length} · score ${ok}</p><p class="tx-big" style="font-size:22px">${CARDS[i][0]}</p>
    <div class="tx-btns">${Object.entries(BOXES).map(b => `<button data-b="${b[0]}">${b[1]}</button>`).join('')}</div></div>`;
    el.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
      const right = b.dataset.b === CARDS[i][1];
      if(right) ok++;
      last = right ? '<span class="tx-ok">✓ Right.</span>' : `<span>✗ ${CARDS[i][0]} → <b>${BOXES[CARDS[i][1]]}</b></span>`;
      i++; draw();
    });
  };
  draw();
};

/* ---------- money moves ---------- */
W['money-machine'] = (el, ctx) => {
  const s = ctx.state.notes.machine = ctx.state.notes.machine || {refund:1000, monthly:200, years:20, pct:5};
  el.innerHTML = `<div class="box"><div class="tx-grid">${field('refund','Tax refund you invest each year (€)',s.refund)}${field('monthly','Monthly saving (€)',s.monthly)}${field('years','Years',s.years)}${field('pct','Return per year you assume (%)',s.pct,'Try 0 too')}</div>
  <div class="out2"></div><div class="tx-btns"><button class="main">Build my money machine</button></div></div>`;
  const out = () => {
    const g = grow(s.monthly, s.refund, Math.min(n(s.years), 60), s.pct), onlyRefund = grow(0, s.refund, Math.min(n(s.years), 60), s.pct);
    el.querySelector('.out2').innerHTML = `<p class="tx-big">${eur(g.value)}</p><table><tbody>${row('You put in', eur(g.paid))}${row('Growth, before tax and costs', eur(g.value - g.paid))}${row('Part that came from tax refunds', eur(onlyRefund.value))}</tbody></table>`;
  };
  bind(el, s, out); out();
  el.querySelector('button').onclick = () => win(ctx, 'machine', 'MONEY MACHINE BUILT');
};
W['invest-tax'] = (el, ctx) => {
  const s = ctx.state.notes.capital = ctx.state.notes.capital || {status:'single', church:0};
  el.innerHTML = `<div class="box"><div class="tx-grid">${select('status','Status',s.status,[['single','Single'],['married','Married, joint']])}${select('church','Church tax',s.church,[[0,'None'],[8,'8%'],[9,'9%']])}
  ${field('interest','Interest and dividends from shares (€)',s.interest)}${field('shares','Gains from selling shares (€)',s.shares)}${field('funds','Income and gains from equity funds (€)',s.funds)}</div>
  <div class="out2"></div><div class="tx-btns"><button class="main">Check my investment tax</button></div></div>`;
  const out = () => { const c = capitalTax(s);
    el.querySelector('.out2').innerHTML = `<p class="tx-big">${eur(c.tax)}</p><table><tbody>${row('Taxed amount', eur(c.taxable))}${row('Allowance still unused', eur(c.freeLeft))}</tbody></table>`; };
  bind(el, s, out); out();
  el.querySelector('button').onclick = () => win(ctx, 'invtax', 'INVESTMENT TAX CHECKED');
};

/* ---------- the lever finder: every legal way in this book, filtered by your life ---------- */
const SITU = [['emp','I am an employee'],['kids','I have children'],['married','I am married'],['home','I own a home or flat'],['rent','I rent out property, or want to'],['side','I have side income or volunteer'],['company','I have, or plan, my own company']];
const LEVERS = [
  ['emp','Job costs above the free line','Part A, section 4.','easy'],
  ['emp','Register a Freibetrag for more net pay each month','Lohnsteuer-Ermäßigung. You must then file.','easy'],
  ['emp','Electric company car or company bike','Electric car: private use taxed on 0.25% of list price a month (list price up to €100,000). Compare with what you give up in salary.','check'],
  ['emp','Employer extras: company pension, shares, €50 vouchers','Section 2 of this part.','easy'],
  ['emp','Severance pay: claim the one-fifth rule','Fünftelregelung: only through your tax return. Agree the payment year before you sign.','advisor'],
  ['emp','Pension buy-back payments from age 50','Extra payments into the state pension to offset early retirement can be deductible.','advisor'],
  ['emp','Prepay basic health and care insurance','Up to three yearly premiums in advance, mainly for private insurance. Frees room for other insurances in later years.','advisor'],
  ['all','Put costs into one year (bunching)','Job items, medical work.','easy'],
  ['all','Saver allowance and Freistellungsauftrag','First €1,000 of investment income free.','easy'],
  ['all','Pension shelters: Altersvorsorgedepot (from 2027), Rürup','Section 4. Money is locked for retirement.','check'],
  ['all','Home bonus and childcare by bank transfer','§ 35a and childcare fees.','easy'],
  ['all','Donations and party contributions','You always pay more than you save.','easy'],
  ['all','Hold gold or crypto for over one year','Gains then tax-free under current rules.','check'],
  ['married','Joint filing (splitting)','Helps most with very different incomes.','easy'],
  ['married','Change tax class well before parental leave','Elterngeld follows net pay. Timing rules are strict.','advisor'],
  ['married','Share capital between both of you','Two saver allowances. Gifts between spouses up to €500,000 per 10 years are tax-free.','check'],
  ['kids','Investments in the child’s name','The child has its own allowances. The money then belongs to the child and can affect insurance or student support.','advisor'],
  ['kids','Gifts every ten years','Up to €400,000 per parent and child without gift tax.','advisor'],
  ['home','Solar panels on your house','Small systems (up to 30 kWp): income is tax-free.','check'],
  ['home','Energy renovation bonus','Part of the cost comes off your tax over several years. The rate is changing for 2027: check before you order.','check'],
  ['rent','Deduct interest, repairs and building wear (AfA)','Losses can lower tax on salary. A loss is still a loss.','advisor'],
  ['rent','Sell after ten years','The gain is then tax-free under current rules.','check'],
  ['side','Volunteer and trainer allowances','Tax-free up to €960 (volunteer) or €3,300 (trainer, teacher) a year.','easy'],
  ['side','Small-business VAT rule','Kleinunternehmer: no VAT charged up to €25,000 turnover in the previous year.','check'],
  ['company','Deduct business costs and plan investments early','Investitionsabzugsbetrag: deduct part of a planned purchase before buying.','advisor'],
  ['company','Keep profits inside a GmbH or holding','About 30% while the money stays in; paying out is taxed again.','advisor']
];
W['levers'] = (el, ctx) => {
  const s = ctx.state.notes.situation = ctx.state.notes.situation || {emp:true};
  const LV = {easy:'do it yourself', check:'compare first', advisor:'ask an advisor'};
  el.innerHTML = `<div class="box">${SITU.map(x => check(x[0], x[1], s[x[0]])).join('')}<div class="out2"></div><div class="tx-btns"><button class="main">Save my lever list</button></div></div>`;
  const out = () => { const mine = LEVERS.filter(l => l[0] === 'all' || s[l[0]]);
    el.querySelector('.out2').innerHTML = `<p class="tx-big">${mine.length} levers for you</p>` + mine.map(l => `<p><b>${l[1]}</b> <span class="run">· ${LV[l[3]]}</span><br><small>${l[2]}</small></p>`).join(''); };
  bind(el, s, out); out();
  el.querySelector('button').onclick = () => win(ctx, 'levers', 'LEVERS SAVED');
};

/* ---------- section 9: the yearly report ---------- */
const DOCS = [['lstb','Lohnsteuerbescheinigung from each employer'],['lohn','Notices for Elterngeld, unemployment or sick pay'],['days','List of office days and home days'],
  ['equip','Invoices for work equipment'],['neben','Nebenkostenabrechnung and craftsmen invoices + bank proof'],['don','Donation receipts'],['med','Medical bills and insurance refunds'],['ins','Insurance and pension yearly statements']];
function markdown(d, year){
  const c = compute(d, year), q = quests(d, year);
  return `# Taximon tax report ${year}\n\nEstimate, not a tax assessment.\n\n` +
    (c.refund == null ? `Total tax for the year: ${eur(c.due)}\n` : `${c.refund >= 0 ? 'Estimated refund' : 'Estimated extra payment'}: ${eur(Math.abs(c.refund))}\n`) +
    `Won by your deductions: ${eur(loot(d, year))}\n\n| Line | Amount |\n|---|---|\n` +
    [['Gross salary', c.gross + (d.status === 'married' ? n(d.pGross) : 0)],['Job costs used', c.wk],['Insurance and pension', c.vorsorge],['Special expenses', c.special],
     ['Extraordinary burdens', c.extraordinary],['Other special expenses', c.moreSpecial],['Lump sums and support', c.lumps],['Income without wage tax', c.side],['Tax on capital income', c.capDue],['Taxable income', c.zve],['Home bonus', c.used35],['Tax due', c.due],['Tax paid', c.paid]].map(r => `| ${r[0]} | ${eur(r[1])} |`).join('\n') +
    `\n\n## Job costs\n` + c.jc.items.filter(i => i[1]).map(i => `- ${i[0]}: ${eur(i[1])}`).join('\n') +
    `\n\n## Quests\n` + q.map(x => `- [${x.done ? 'x' : ' '}] ${x.title}${x.done ? '' : ' — ' + x.tip}`).join('\n') +
    `\n\n## Documents\n` + DOCS.map(x => `- [${d['doc_' + x[0]] ? 'x' : ' '}] ${x[1]}`).join('\n') +
    `\n\nFile by: ${RULES[year].due}. Voluntary return: until ${RULES[year].last}.\n`;
}
Core.DOCS = DOCS; Core.markdown = markdown;
W['tax-report'] = (el, ctx) => {
  const notes = ctx.state.notes;
  notes.years = notes.years || {};
  const year = notes.reportYear = notes.reportYear || 2026;
  const jobs = notes.jobs && String(notes.jobs.year) === String(year) ? notes.jobs : {};
  const d = notes.years[year] = notes.years[year] || {...jobs, status:'single', church:0};
  const married = d.status === 'married';
  const group = (title, body, open) => `<details class="tx-g" ${open ? 'open' : ''}><summary>${title}</summary><div>${body}</div></details>`;
  el.innerHTML = `<div class="box">
    <div class="tx-grid">${select('reportYear','Tax year',year,YEARS())}${select('status','Status',d.status,[['single','Single'],['married','Married, joint']])}
      ${select('church','Church tax',d.church,[[0,'None'],[8,'8% (Bavaria, Baden-Württemberg)'],[9,'9% (all other states)']])}${field('kids','Children with Kindergeld',d.kids)}</div>
    ${check('alone','Single parent living alone with the child',d.alone)}
    ${group('1 · Your Lohnsteuerbescheinigung', `<div class="tx-grid">${field('gross','Line 3: gross salary (€)',d.gross)}${field('lst','Line 4: wage tax paid',d.lst)}${field('soliPaid','Line 5: solidarity surcharge',d.soliPaid)}${field('churchPaid','Line 6: church tax',d.churchPaid)}
      ${field('pension','Line 23: your pension share',d.pension,'Empty = estimate')}${field('health','Line 25: health insurance',d.health,'Empty = estimate')}${field('care','Line 26: care insurance',d.care)}${field('unemp','Line 27: unemployment',d.unemp)}
      ${field('travelMoney','Line 17: tax-free travel money',d.travelMoney)}${field('replacement','Elterngeld, sick pay etc. (€)',d.replacement)}
      ${married ? field('pGross','Partner: gross salary',d.pGross,'Add partner’s taxes and insurance to the lines above') + field('pCosts','Partner: job costs',d.pCosts) : ''}</div>`, true)}
    ${group('2 · Job costs', `<div class="tx-grid">${JOB_FIELDS(d)}</div>${check('account','Bank account fee (€16)',d.account)}`)}
    ${group('3 · Life costs', `<div class="tx-grid">${field('ruerup','Rürup pension paid (€)',d.ruerup)}${field('insurance','Liability and other insurances',d.insurance)}${field('donations','Donations',d.donations)}${field('childcare','Childcare fees',d.childcare)}
      ${field('medical','Medical costs you paid yourself',d.medical)}${field('household','Household services: labour (€)',d.household)}${field('craftsmen','Craftsmen: labour (€)',d.craftsmen)}${field('minijob','Household Minijob wages',d.minijob)}</div>`)}
    ${group('4 · Documents I have', DOCS.map(x => check('doc_' + x[0], x[1], d['doc_' + x[0]])).join(''))}
    <div class="tx-btns"><button class="main build">Build my ${year} report</button></div><div class="out2"></div></div>`;
  const out = () => {
    const box = el.querySelector('.out2');
    if(!d.built || !n(d.gross)){ box.innerHTML = '<p class="run">Type at least your gross salary, then press Build.</p>'; return; }
    const c = compute(d, year), q = quests(d, year), got = q.filter(x => x.done).length;
    const stars = '★'.repeat(Math.round(5 * got / q.length)).padEnd(5, '☆');
    const saved = Object.keys(notes.years).sort().filter(y => notes.years[y].built && n(notes.years[y].gross));
    box.innerHTML = `<h3>Tax report ${year} ${stars}</h3><p>${c.refund == null ? 'Total tax for the year (type line 4 to see your refund)' : c.refund >= 0 ? 'Estimated refund' : 'Estimated extra payment'}</p>
    <p class="tx-big">${eur(c.refund == null ? c.due : Math.abs(c.refund))}</p><p>Your own deductions are worth <b>${eur(loot(d, year))}</b> this year.</p>
    ${c.estimated ? '<p class="run">Insurance lines are estimated. Type lines 23 to 27 for a better number.</p>' : ''}
    <table><tbody>${row('Job costs used' + (c.jc.sum <= LUMP ? ' (free line)' : ''), eur(c.wk))}${c.union ? row('Union dues on top', eur(c.union)) : ''}${c.relief ? row('Single-parent relief', eur(c.relief)) : ''}
    ${c.side ? row('Income without wage tax', eur(c.side)) : ''}${c.moreSpecial ? row('Education, school, maintenance', eur(c.moreSpecial)) : ''}${c.lumps ? row('Lump sums and support', eur(c.lumps)) : ''}
    ${row('Insurance and pension', eur(c.vorsorge))}${row('Special expenses', eur(c.special))}${row('Extraordinary burdens', eur(c.extraordinary))}${row('Taxable income (zvE)', eur(c.zve), 'tx-sum')}
    ${row('Income tax' + (c.kfbUsed ? ' with child allowance' : ''), eur(c.tax))}${c.used35 ? row('Home bonus', '−' + eur(c.used35)) : ''}${c.clawback ? row('Kindergeld added back', eur(c.clawback)) : ''}
    ${row('Soli + church tax', eur(c.soliDue + c.churchDue))}${c.capDue ? row('Tax on capital income', eur(c.capDue)) : ''}${row('Tax due', eur(c.due), 'tx-sum')}${row('Tax already paid', eur(c.paid))}</tbody></table>
    <h4>Quests ${got}/${q.length}</h4>${q.map(x => `<p class="${x.done ? 'tx-ok' : 'tx-no'}">${x.done ? '✓' : '○'} <b>${x.title}</b>${x.done ? '' : '<br><small>' + esc(x.tip) + '</small>'}</p>`).join('')}
    <p><b>Deadline:</b> ${RULES[year].due}. Voluntary return: until ${RULES[year].last}.</p>
    ${saved.length > 1 ? `<h4>Year by year</h4><table><thead><tr><th>Year</th><th class="tx-n">Refund</th><th class="tx-n">Won by you</th><th class="tx-n">Quests</th></tr></thead><tbody>${saved.map(y => { const yd = notes.years[y], yc = compute(yd, y), yq = quests(yd, y); return `<tr><td>${y}</td><td class="tx-n">${yc.refund == null ? '—' : eur(yc.refund)}</td><td class="tx-n">${eur(loot(yd, y))}</td><td class="tx-n">${yq.filter(x => x.done).length}/${yq.length}</td></tr>`; }).join('')}</tbody></table>` : ''}
    <div class="tx-btns"><button class="dl">Download report (.md)</button>${saved.length > 1 && !done(ctx, 'two') ? '<button class="cmp">I compared my years</button>' : ''}</div>`;
    box.querySelector('.dl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([markdown(d, year)], {type:'text/markdown'})); a.download = `tax-report-${year}.md`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    const cmp = box.querySelector('.cmp'); if(cmp) cmp.onclick = () => win(ctx, 'two', 'TWO YEARS COMPARED');
  };
  el.querySelectorAll('[data-k]').forEach(i => i.oninput = i.onchange = () => {
    const k = i.dataset.k;
    if(k === 'reportYear'){ notes.reportYear = +i.value; ctx.save(); return W['tax-report'](el, ctx); }
    d[k] = i.type === 'checkbox' ? i.checked : i.value; ctx.save();
    if(k === 'status') return W['tax-report'](el, ctx);
    out();
  });
  el.querySelector('.build').onclick = () => {
    d.built = !!n(d.gross); ctx.save(); out();
    if(d.built) win(ctx, 'report', 'REPORT CREATED');
  };
  out();
};
}
