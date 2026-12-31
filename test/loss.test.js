global.window = {};
require('../widgets.js');
const assert = require('assert'), T = window.Taximon, c = T.capitalTax;
// share losses do not reduce interest; other losses reduce share gains
assert.deepStrictEqual([c({interest:'3000', shareLoss:'500'}).taxable, c({interest:'3000', shareLoss:'500'}).shareLossLeft], [2000, 500]);
assert.strictEqual(c({shares:'5000', otherLoss:'2000'}).taxable, 2000);
assert.strictEqual(c({shares:'500', otherLoss:'2000'}).lossLeft, 1500);
assert.strictEqual(c({funds:'5000', fundLoss:'1000'}).taxable, 1800);
assert.strictEqual(Math.round(c({dividends:'3000', foreignTax:'300'}).tax * 100) / 100, 211);
const base = {status:'single', gross:'60000', lst:'11000'}, run = x => T.compute({...base, ...x}, 2026);
assert.strictEqual(run({salesGain:'3000', salesLoss:'2500'}).due, run({}).due);
assert.strictEqual(run({salesLoss:'700'}).salesLossLeft, 700);
assert.strictEqual(run({salesGain:'3000', salesLossPrev:'3000'}).due, run({}).due);
assert.strictEqual(run({lossPrev:'5000'}).zve, run({}).zve - 5000);
assert.strictEqual(run({sideProfit:'-4000'}).zve, run({}).zve - 4000);
// couples: partner fields count only when married; job costs and withheld tax add up
const wed = {status:'married', pGross:'40000', pLst:'5000'};
assert.strictEqual(run(wed).paid, 16000);
assert.ok(run({...wed, pKm:'30', pOfficeDays:'200'}).due < run(wed).due);
assert.strictEqual(run({pKm:'30', pOfficeDays:'200', pLst:'5000'}).due, run({}).due);
assert.ok(run({...wed, pPension:'3720', pHealth:'3500'}).vorsorge > 0);
assert.strictEqual(run({...wed, salesGain:'0', pReplacement:'5000'}).due > run(wed).due, true);
// each spouse has an own €1,000 limit
const two = x => run({status:'married', ...x}).due, none = two({});
assert.strictEqual(two({salesGain:'900', pSalesGain:'900'}), none);
assert.ok(two({salesGain:'1800'}) > none);
assert.strictEqual(two({salesGain:'1500', pSalesLoss:'1500'}), none);
assert.strictEqual(run({status:'married', pSalesLoss:'600'}).salesLossLeft, 600);
assert.strictEqual(run({pSalesGain:'5000'}).due, run({}).due);
console.log('loss and couple rules OK');
