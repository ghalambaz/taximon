global.window = {};
require('../web/hints.js');
const assert = require('assert'), H = window.Hints;
assert.deepStrictEqual(H.workdays(2025), {weekdays:261, holidays:9, days:252});
assert.deepStrictEqual(H.workdays(2026), {weekdays:261, holidays:7, days:254});
assert.ok(H.check({officeDays:'200', homeDays:'60'}, 2025));
assert.strictEqual(H.check({officeDays:'200', homeDays:'52'}, 2025), '');
console.log('hint rules OK');
