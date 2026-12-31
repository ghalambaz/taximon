// node test/tax.test.js
const assert = require('node:assert');
global.window = {};
require('../widgets.js');
const T = window.Taximon;
// free allowance and the joins between the tariff zones
for (const [y, r] of Object.entries(T.RULES)) {
  assert.equal(T.tariff(r.gf, y), 0);
  for (const edge of [r.z2, r.z3, 277825])
    assert.ok(Math.abs(T.tariff(edge + 1, y) - T.tariff(edge, y)) <= 1, `${y} jump at ${edge}`);
}
assert.equal(T.tariff(50000, 2026), 10548);
assert.equal(T.incomeTax(100000, 2026, true), 2 * T.tariff(50000, 2026));
assert.equal(T.soli(20350, 2026, false), 0);
assert.equal(T.commute(30, 200, 2026), 2280);
assert.equal(T.commute(30, 200, 2025), 1960);
assert.equal(T.ownShare(40000, 0, false), 0.05 * 15340 + 0.06 * (40000 - 15340));
const base = {status: 'single', gross: '50000', lst: '7500'};
const a = T.compute(base, 2026);
assert.equal(a.wk, 1230);
assert.equal(T.loot(base, 2026), 0);
const rich = {...base, km: '30', officeDays: '180', homeDays: '40', equipment: '900', craftsmen: '2000'};
assert.ok(T.compute(rich, 2026).refund > a.refund);
assert.ok(T.loot(rich, 2026) > 400);
assert.equal(T.compute({...base, union: '300'}, 2026).union, 300);
assert.equal(T.compute({...base, union: '300'}, 2025).union, 0);
assert.equal(T.compute({...base, gross: '150000', status: 'married', kids: '1'}, 2026).kfbUsed, true);
for (const k of ['due', 'zve', 'vorsorge']) assert.ok(Number.isFinite(T.compute({}, 2026)[k]));
console.log('tax rules OK', Math.round(a.due), Math.round(a.refund), Math.round(T.loot(rich, 2026)));
assert.deepEqual(T.grow(100, 0, 1, 0), {paid: 1200, value: 1200});
assert.ok(T.grow(100, 1200, 10, 5).value > T.grow(100, 1200, 10, 0).value);
assert.equal(T.capitalTax({funds: '2000'}).taxable, 400);
assert.equal(Math.round(T.capitalTax({interest: '2000'}).tax * 100) / 100, 263.75);
console.log('money rules OK');

// interview answers
const due = x => T.compute({...base, ...x}, 2026).due;
assert.ok(due({gdb: '50'}) < due({}));
assert.equal(T.compute({...base, gdb: '50', careLevel: '3'}, 2026).lumps, 1140 + 1100);
assert.equal(due({sideProfit: '400'}), due({}));                       // hardship allowance
assert.ok(due({sideProfit: '2000'}) > due({}));
assert.ok(due({rentIncome: '6000', rentCosts: '9000'}) < due({}));     // rental loss
assert.equal(due({salesGain: '999'}), due({}));
assert.equal(due({trainerPay: '3300'}), due({}));
assert.equal(Math.round(due({}) - due({party: '200'})) >= 100, true);
assert.equal(T.compute({...base, interest: '3000', capPaid: '0'}, 2026).capDue, 527.5);
assert.equal(T.compute({status: 'single', interest: '3000'}, 2026).capDue, 0); // normal rate is cheaper
assert.equal(T.jobCosts({dhRent: '1400', dhMonths: '12'}, 2026).sum, 12000);
console.log('interview rules OK');
