const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
async function run(folder, target, fileName, scenario) {
  const code = fs.readFileSync(folder + '/register.js', 'utf8');
  const start = code.indexOf('(function (global) {');
  const snippet = code.slice(start, code.indexOf('})(window);', start) + '})(window);'.length);
  const elements = Object.fromEntries(['exportJsonButton', 'changeJsonTargetButton', 'importJsonInput'].map(id => [id, { disabled: false, addEventListener(type, fn) { this[type] = fn; } }]));
  const events = [], alerts = [];
  let saved, abort = false;
  const stream = { async write(text) { events.push('write'); if (scenario === 'write-error') throw new Error('locked'); saved = JSON.parse(text); }, async close() { events.push('close'); }, async abort() { abort = true; } };
  const handle = { name: fileName, async getFile() { return { text: async () => scenario === 'invalid' ? '{bad' : JSON.stringify([{ cardId: 'kept', value: 1 }, { cardId: 'edited', value: 1 }]) }; }, async createWritable() { events.push('createWritable'); return stream; } };
  const ctx = { console: { error() {} }, alert: msg => alerts.push(msg), normalizeEffectCard: c => c, document: { getElementById: id => elements[id] }, fetch: () => { throw Error('直接保存でページ側JSONを取得してはいけない'); } };
  ctx.window = ctx;
  ctx.showSaveFilePicker = () => {};
  ctx[target] = { async pick(options, force) { events.push('pick'); assert.equal(force, scenario === 'repick'); if (scenario === 'cancel') { const e = new Error(); e.name = 'AbortError'; throw e; } return handle; }, async remember() { events.push('remember'); } };
  vm.createContext(ctx); vm.runInContext(snippet, ctx);
  ctx.CardRegistration.bindBackup({ fileName, storeName: 'cards', isCard: c => typeof c.value === 'number', openDatabase: async () => {
    events.push('database');
    return { transaction() { const tx = { objectStore: () => ({ getAll: () => ({ result: [{ cardId: 'edited', value: 2 }, { cardId: 'added', value: 3 }] }) }) }; setImmediate(() => tx.oncomplete()); return tx; } };
  } });
  await elements[scenario === 'repick' ? 'changeJsonTargetButton' : 'exportJsonButton'].click();
  assert.equal(events[0], 'pick', '重い処理より先に保存先を取得する');
  assert.equal(elements.exportJsonButton.disabled, false);
  if (scenario === 'invalid' || scenario === 'cancel') { assert.ok(!events.includes('createWritable')); assert.equal(alerts.length, scenario === 'cancel' ? 0 : 1); }
  else if (scenario === 'write-error') { assert.ok(abort); assert.ok(!events.includes('remember')); }
  else { assert.deepEqual(saved, [{ cardId: 'kept', value: 1 }, { cardId: 'edited', value: 2 }, { cardId: 'added', value: 3 }]); assert.ok(events.includes('close')); assert.ok(events.includes('remember')); }
}
(async () => {
  for (const game of [['ヴァンガード/VGカードリスト', 'vgcardsSaveTarget', 'cards_data.json'], ['デュエル・マスターズ/DMカードリスト', 'dmcardsSaveTarget', 'DM-cards_data.json']]) {
    for (const scenario of ['save', 'repick', 'invalid', 'cancel', 'write-error']) await run(...game, scenario);
  }
  console.log('直接保存10ケース成功: 既存カード保持・編集反映・保存先変更・不正JSON中止・キャンセル・書き込み失敗時abort');
})().catch(error => { console.error(error); process.exitCode = 1; });
