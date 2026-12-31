/* "How do I count this?" hints for the interview. Legal amounts name their paragraph;
   amounts that are only common office practice say so. */
{
/* Monday to Friday, minus the nine holidays that apply in every state (state holidays come on top) */
function workdays(year){
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30,
    l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  const easter = Date.UTC(year, Math.floor(n / 31) - 1, n % 31 + 1), day = 864e5, weekend = t => [0, 6].includes(new Date(t).getUTCDay());
  let weekdays = 0;
  for(let t = Date.UTC(year, 0, 1); t < Date.UTC(year + 1, 0, 1); t += day) if(!weekend(t)) weekdays++;
  const holidays = [Date.UTC(year, 0, 1), easter - 2 * day, easter + day, Date.UTC(year, 4, 1), easter + 39 * day, easter + 50 * day, Date.UTC(year, 9, 3), Date.UTC(year, 11, 25), Date.UTC(year, 11, 26)]
    .filter(t => !weekend(t)).length;
  return {weekdays, holidays, days: weekdays - holidays};
}
const count = y => { const w = workdays(y); return `<p><b>${y}:</b> ${w.weekdays} weekdays (Monday to Friday) − ${w.holidays} nationwide holidays on weekdays = <b>${w.days} possible working days</b> for a 5-day week. Subtract your state's extra holidays, vacation, sick days and training days.</p>
  <p>Example: ${w.days} − 1 state holiday − 30 vacation − 8 sick = ${w.days - 39} days worked. Split these into office days and home days.</p>`; };
const wrong = `<p><b>If the number is wrong:</b> the tax office may ask for proof (a calendar, an employer letter, time records) and change the result. If you notice after filing, correct it: before the assessment send a corrected return, afterwards object within one month. If a mistake made your tax too low, you must report it (§ 153 AO). Knowingly false numbers are tax evasion (§ 370 AO).</p>`;
const HINTS = {
  has_home: y => count(y) + '<p>Each home day is worth €6, up to €1,260 (210 days). Keep a simple list of the dates.</p>',
  homeDays: y => count(y) + '<p>Count days on which you worked mainly at home and did not go to the office. €6 a day, at most €1,260 (§ 4 (5) no. 6c EStG). No receipt is needed for the amount, but you should be able to show the days.</p>' + wrong,
  officeDays: y => count(y) + '<p>Count only days you actually went. Offices often accept about 220 to 230 days for a full-time 5-day week without questions. That is practice, not law, and does not allow you to claim days you did not travel.</p>' + wrong,
  km: () => '<p>Use the shortest road distance one way and drop the fraction: 17.8 km counts as 17. A longer route counts only if it is clearly quicker and you really use it.</p>',
  equipment: () => '<p>Offices often accept about €110 a year without receipts. This is practice, not a right. Above it, keep invoices. An item over €800 before VAT is normally spread over several years, but computers and software may be written off at once.</p>',
  phone: () => '<p>Without single-call records, 20% of the bill up to €20 a month is accepted if your job needs calls from your own phone (wage tax guidelines). Keep the bills.</p>',
  account: () => '<p>The €16 is accepted without proof by most offices. It is practice, not law.</p>',
  union: () => '<p>Keep the yearly fee statement.</p>',
  donations: () => '<p>Up to €300 per donation a bank statement is usually enough as proof; larger gifts need a donation receipt (§ 50 EStDV). Do not claim donations you cannot show.</p>',
  craftsmen: () => '<p>Proof is required: an invoice and a bank transfer. Cash payments do not count (§ 35a EStG).</p>',
  household: () => '<p>Use the labour share only, with an invoice or your yearly service charge statement, paid by bank.</p>',
  medical: () => '<p>Keep prescriptions and invoices. Only the part above your own reasonable share counts (§ 33 EStG).</p>',
  days24: () => '<p>Keep dates, places and reasons of each trip. The daily amounts need no food receipts.</p>',
  status: () => '<p>Filing together (splitting) usually helps most when the two incomes differ a lot. You can change the choice until the assessment is final.</p>',
  church: () => '<p>Look at your wage statement: if church tax was taken, choose your state\'s rate.</p>',
  kids: () => '<p>Count children you got Kindergeld for in any month of the year. Keep each child\'s tax ID at hand.</p>',
  lst: () => '<p>This is the tax already paid. Without it no refund can be estimated.</p>',
  training: () => '<p>Keep invoices and a note on why the course helps your work. Subtract anything your employer paid back.</p>',
  moving: () => '<p>A move counts when work is the reason, for example a new job or a much shorter way to work. Keep the contract and invoices.</p>',
  tripPaid: () => '<p>Enter what your employer paid without tax, so the same cost is not counted twice.</p>',
  dhRent: () => '<p>Rent and running costs count up to €1,000 a month in Germany (§ 9 EStG). Keep the lease and bank statements, and show that your main home is elsewhere and you share its costs.</p>',
  replacement: () => '<p>Use the yearly statement from the office or health insurer that paid you.</p>',
  insurance: () => '<p>Liability, accident and disability insurance can count; home contents insurance does not. Often the limit is already used up by health and care insurance, so the effect can be zero.</p>',
  childcare: () => '<p>You need an invoice and a bank transfer; cash does not count. Food and lessons such as music or sport are not childcare (§ 10 EStG).</p>',
  support: () => '<p>Pay by bank transfer and keep proof that the person depends on you, including their income and savings (§ 33a EStG).</p>',
  interest: () => '<p>Use the yearly tax certificate (Steuerbescheinigung) from each bank, not your account statements.</p>',
  salesGain: () => '<p>Keep purchase date, price and sale date for every item. The €1,000 is a limit, not an allowance: from €1,000 on, the whole gain is taxed (§ 23 EStG).</p>',
  trainerPay: () => '<p>Ask the club for a written statement. The tax-free limit applies to part-time work for charities or public bodies.</p>',
  otherIncome: () => '<p>From €256 on, the whole amount is taxed (§ 22 no. 3 EStG).</p>',
  rentCosts: () => '<p>Land is not depreciated, only the building. Keep invoices and the loan statement.</p>',
  shareLoss: () => '<p>To offset a loss at one bank against gains at another, ask the losing bank for a loss certificate (Verlustbescheinigung) by 15 December (§ 43a EStG). Unused losses carry forward.</p>',
  foreignTax: () => '<p>Use the figure on your broker\'s statement. Tax above the treaty rate is reclaimed from the foreign country, not credited here (§ 32d (5) EStG).</p>',
  salesLoss: () => '<p>Keep a full trade export from every app: date, amount, price in euros. Unused losses can go back one year or forward (§ 23 (3) EStG).</p>',
  lossPrev: () => '<p>Only a loss the office has formally recorded counts. Look for the loss notice from the earlier year (§ 10d EStG).</p>',
  gross: () => '<p>Copy the figure from your wage statement; the office receives the same data from your employer, so a typo shows up.</p>'
};
/* one short tip at the top of each page */
const PAGE_TIPS = {
  'About you':'Have your tax ID and last assessment ready. A wrong tick here changes the whole result.',
  'What applies to you?':'When unsure, tick it: an empty page costs nothing, a forgotten one can cost money.',
  'Your salary':'Copy line by line from the wage statement. Do not use your monthly payslips.',
  'Insurance from your payslip':'These are on the same wage statement, lines 22 to 27.',
  'Way to work':'The allowance is per day you went, one way only, whatever transport you used.',
  'Working from home':'A short list of dates written during the year is the easiest proof.',
  'Things you bought for work':'Keep invoices even for small things. Private use must be left out.',
  'Business trips':'Note date, start and end time, place and reason for each trip.',
  'Second home for work':'This is checked often. Collect the proof before you claim it.',
  'Replacement income':'Leaving this out is a common cause of a surprise payment or a correction.',
  'Provisions for old age and insurance':'Providers send or report a yearly statement. Use that figure.',
  'Donations and education':'Only gifts without anything in return count.',
  'Your children':'Each child has a separate Anlage Kind in ELSTER.',
  'Home and household':'No invoice or cash payment means no tax reduction.',
  'Health, disability and care':'Collect receipts all year; they only help once the total is large enough.',
  'Maintenance and support':'Cash is a problem here. Transfer the money and keep the statements.',
  'Capital income':'Even when your bank took the tax, filing can return some if your allowance was unused.',
  'Private sales':'Include losses too: they can reduce gains of the same kind.',
  'Side income':'Keep income and costs in one simple list.',
  'Rented property':'Count money in the year it was paid or received.',
  'Your partner: salary':'Use your partner\'s own statement, not an estimate.',
  'Your partner: job costs':'The €1,230 allowance applies to each of you separately.',
  'Losses from earlier years':'A carried loss lowers taxable income before private deductions.',
  'Your documents':'Keep everything at least until the assessment is final, better for several years.'
};
/* a warning when office and home days together cannot be right */
function check(a, year){
  const used = (+a.officeDays || 0) + (+a.homeDays || 0), w = workdays(year);
  return used > w.days ? `Office days and home days add up to ${used}, but ${year} has at most ${w.days} working days in a 5-day week. Check the numbers, unless you also worked weekends or 6 days a week.` : '';
}
window.Hints = {workdays, check, page: title => PAGE_TIPS[title] ? `<p class="tipbox"><b>Tip</b> ${PAGE_TIPS[title]}</p>` : '', of: (key, year) => HINTS[key] ? `<details class="hint"><summary>How do I count this, and what proof do I need?</summary>${HINTS[key](year)}</details>` : ''};
}
