const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '../..');
const { fillOrderSubtypes, normalizeOrderSubtype } = require('../../VG/VGカードリスト/card-metadata.js');
const kept = {cardId: 'kept', name: '既存', value: 1};
const edited = {cardId: 'edited', name: '編集中', value: 1};
const updates = [{...edited, value: 2}, {cardId: 'added', name: '追加', value: 3}];

function environment(game, target, files, scenario, storedFolders = new Map()) {
  const events = [];
  const filename = target.split('/').at(-1);
  const missing = () => Object.assign(Error('missing'), {name: 'NotFoundError'});
  let staleRead = scenario === 'stale snapshot';
  let staleWrite = scenario === 'stale snapshot';

  function directory(prefix) {
    return {
      name: prefix.split('/').filter(Boolean).at(-1) || game,
      async queryPermission() { return 'granted'; },
      async getDirectoryHandle(name) {
        const nested = prefix + name + '/';
        if (![...files.keys()].some(key => key.startsWith(nested))) throw missing();
        return directory(nested);
      },
      async getFileHandle(name, options) {
        assert.equal(options?.create, undefined, '公開ファイルの新規作成は禁止');
        const key = prefix + name;
        if (!files.has(key)) throw missing();
        return {
          async getFile() {
            const text = files.get(key);
            return {name, async text() {
              if (staleRead) {
                staleRead = false;
                throw new DOMException('Stale snapshot', 'InvalidStateError');
              }
              return text;
            }, size: text.length, lastModified: 0};
          },
          async createWritable(options) {
            assert.equal(options.mode, 'exclusive');
            if (scenario !== 'workspace success') assert.equal(name, filename);
            events.push('open');
            let stage;
            return {
              async write(text) {
                stage = text;
                if (scenario === 'write failure') throw Error('write failed');
              },
              async close() {
                if (scenario === 'close failure') throw Error('close failed');
                if (staleWrite) {
                  staleWrite = false;
                  files.set(key, '["existing","other editor"]');
                  throw new DOMException('Stale snapshot', 'InvalidStateError');
                }
                events.push('commit');
                files.set(key, stage);
              },
              async abort() { events.push('abort'); }
            };
          }
        };
      }
    };
  }

  const context = vm.createContext({
    document: {
      currentScript: {src: 'https://example.com/' + game + '/assets/json-publisher.js', dataset: {game}},
      addEventListener() {}
    },
    navigator: {},
    URL,
    DOMException,
    setTimeout,
    console: {error() {}},
    VGCardMetadata: {normalize: value => value, normalizeOrderSubtype, fillOrderSubtypes},
    normalizeEffectCard: value => value
  });
  context.window = context;
  context.storedFolders = storedFolders;
  context.showDirectoryPicker = async () => {
    events.push('pick');
    if (scenario === 'cancel') throw Object.assign(Error('cancelled'), {name: 'AbortError'});
    return directory('');
  };
  for (const script of ['assets/card-catalog.js', 'assets/json-publisher.js']) {
    vm.runInContext(fs.readFileSync(path.join(root, game, script), 'utf8'), context);
    if (script.endsWith('card-catalog.js')) {
      vm.runInContext(`
        BrowserData.request = async (_, store, operation) => {
          return operation({
            get: key => storedFolders.get(key),
            put: (value, key) => storedFolders.set(key, value),
            getAll: () => browserRows
          });
        };
        CardCatalog.convertExportImages = async () => {};
        CardCatalog.preferPublishedImages = async () => {};
      `, context);
    }
  }
  return {context, events};
}

async function verifySharedFolder() {
  const paths = [
    ['VG', 'VGカードリスト/cards_data.json'],
    ['VG', 'VGデッキ作成/VG-decks_data.json'],
    ['DM', 'DMカードリスト/DM-cards_data.json'],
    ['WS', 'WSカードリスト/WS-cards_data.json'],
    ['YGO', 'YGOカードリスト/YGO-cards_data.json'],
    ['PKM', 'PKMカードリスト/PKM-cards_data.json']
  ];
  const files = new Map(paths.map(([game, file]) => [game + '/' + file, '["既存"]']));
  const stored = new Map();
  for (const [i, [game, file]] of paths.entries()) {
    const {context, events} = environment(game, file, files, 'workspace success', stored);
    if (i) context.showDirectoryPicker = () => { throw Error('共通フォルダを選び直してはいけない'); };
    await vm.runInContext(`JsonPublisher.publish(${JSON.stringify(file)}, rows => [...rows, "新規"])`, context);
    assert.deepEqual(JSON.parse(files.get(game + '/' + file)), ['既存', '新規']);
    if (!i) assert.equal(events.filter(event => event === 'pick').length, 1);
  }
}

async function verifyLegacyCards(game, scenario) {
  const folder = game + 'カードリスト';
  const filename = game === 'VG' ? 'cards_data.json' : 'DM-cards_data.json';
  const target = folder + '/' + filename;
  const part = (game === 'VG' ? 'cards_data' : 'DM-cards_data') + '.parts/cards-1-abcd.json';
  const before = scenario === 'invalid JSON' ? '{bad' : scenario.startsWith('split')
    ? JSON.stringify({format: 'card-catalog-parts-v1', count: 2, order: [1, 0], parts: [part]})
    : JSON.stringify([kept, edited]);
  const files = new Map(scenario === 'wrong folder' ? [] : [[target, before]]);
  if (scenario === 'split success') files.set(folder + '/' + part, JSON.stringify([edited, kept]));
  const {context, events} = environment(game, target, files, scenario);
  const alerts = [];
  const button = {disabled: false, addEventListener(type, action) { this[type] = action; }};
  context.document.getElementById = id => id === 'exportJsonButton' ? button : null;
  context.alert = message => alerts.push(message);
  const source = fs.readFileSync(path.join(root, game, folder, 'register.js'), 'utf8');
  const start = source.indexOf('(function (global) {');
  const end = source.indexOf('})(window);', start) + '})(window);'.length;
  vm.runInContext(source.slice(start, end), context);
  const local = scenario === 'empty result'
    ? [kept, edited].map(row => ({cardId: row.cardId, catalogDeleted: true})) : updates;
  context.CardRegistration.bindBackup({
    fileName: filename,
    storeName: 'cards',
    isCard: card => typeof card.value === 'number',
    async openDatabase() {
      events.push('database');
      return {
        transaction() {
          const tx = {objectStore: () => ({getAll: () => ({result: local})})};
          setImmediate(() => tx.oncomplete());
          return tx;
        }
      };
    }
  });
  await button.click();
  assert.equal(events[0], 'pick');
  assert.equal(button.disabled, false);
  if (scenario.endsWith('success')) {
    assert.deepEqual(JSON.parse(files.get(target)), [kept, ...updates]);
    assert.ok(events.includes('commit'));
    assert.match(alerts[0], /上書きしました/);
  } else {
    assert.equal(files.get(target), scenario === 'wrong folder' ? undefined : before);
    assert.ok(!events.includes('commit'));
    if (scenario.endsWith('failure')) assert.deepEqual(events.slice(-2), ['open', 'abort']);
    else assert.ok(!events.includes('open'));
    assert.match(alerts[0], /更新できませんでした/);
  }
}

function verifyVanguardOrderSubtype() {
  const target = 'VGカードリスト/cards_data.json';
  const {context} = environment('VG', target, new Map(), 'success');
  const source = fs.readFileSync(path.join(root, 'VG', 'VGカードリスト', 'register.js'), 'utf8');
  const start = source.indexOf('(function (global) {');
  const end = source.indexOf('})(window);', start) + '})(window);'.length;
  vm.runInContext(source.slice(start, end), context);
  const published = {cardId: 'order', name: '既存オーダー', cardType: 'セットオーダー', orderSubtype: '楽装'};
  const local = {...published, orderSubtype: undefined, effect: 'ブラウザーで編集済み'};
  const merge = context.CardRegistration.mergeExportCards;
  assert.deepEqual({...merge([published], [local])[0]}, {...published, effect: local.effect});
  assert.equal(merge([published], [{...local, orderSubtype: '魔法'}])[0].orderSubtype, '魔法');
  assert.equal(merge([published], [{...local, name: '別カード'}])[0].orderSubtype, undefined);
  const reprint = {...local, cardId: 'reprint'};
  assert.equal(fillOrderSubtypes([published, reprint])[1].orderSubtype, '楽装');
  assert.equal(fillOrderSubtypes([published, {...reprint, grade: 1}])[1].orderSubtype, undefined);
  assert.equal(fillOrderSubtypes([published, {...published, orderSubtype: '魔法'}, reprint])[2].orderSubtype, undefined);
}

async function verifyVanguardFileChange() {
  const target = 'VGカードリスト/cards_data.json';
  const files = new Map([[target, '["existing"]']]);
  const {context, events} = environment('VG', target, files, 'stale snapshot');
  await vm.runInContext(`JsonPublisher.publish(${JSON.stringify(target)}, rows => [...rows, "my edit"])`, context);
  assert.deepEqual(JSON.parse(files.get(target)), ['existing', 'other editor', 'my edit']);
  assert.deepEqual(events, ['pick', 'open', 'abort', 'open', 'commit']);
}

async function verifyGenericCards(game) {
  const target = game + 'カードリスト/' + game + '-cards_data.json';
  const records = [{id: 'updated', name: '先に発行したカード', updatedAt: '2026-12-12T12:00:00Z'}];
  const disk = {game, kind: 'cards', records};
  const files = new Map([[target, JSON.stringify(disk)]]);
  const {context, events} = environment(game, target, files, 'success');
  context.game = {id: game};
  context.browserRows = [{id: 'updated', name: '古いカード', updatedAt: '2026-12-11T12:00:00Z'}, {id:'new', name:'新規'}];
  vm.runInContext(fs.readFileSync(path.join(root, game, 'assets/data.js'), 'utf8'), context);
  assert.equal(await vm.runInContext("TcgData.publish('cards')", context), 2);
  assert.deepEqual(JSON.parse(files.get(target)).records, [...records, context.browserRows[1]]);
  const wrong = JSON.stringify({...disk, game: 'DM'});
  files.set(target, wrong);
  await assert.rejects(vm.runInContext("TcgData.publish('cards')", context), /JSONを選んでください/);
  assert.equal(files.get(target), wrong);
  assert.equal(events.filter(event => event === 'open').length, 1);
}

(async () => {
  for (const game of ['VG', 'DM']) {
    for (const scenario of ['success', 'split success', 'split missing', 'wrong folder', 'invalid JSON', 'cancel', 'write failure', 'close failure']) {
      await verifyLegacyCards(game, scenario);
    }
  }
  await verifyLegacyCards('VG', 'empty result');
  verifyVanguardOrderSubtype();
  await verifyVanguardFileChange();
  for (const game of ['WS', 'YGO', 'PKM']) await verifyGenericCards(game);
  await verifySharedFolder();
  console.log('PASS: 5タイトルのカードJSON直接保存、既存行・分割データの保持、失敗時の原本保護');
})().catch(error => { console.error(error); process.exitCode = 1; });
