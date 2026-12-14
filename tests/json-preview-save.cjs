const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {once} = require('node:events');
const {createPreview} = require('../tools/preview.cjs');
const {targets} = require('../tools/json-publication.cjs');

const source = path.resolve(__dirname, '../..');
const target = 'DM/DMデッキ作成/DM-decks_data.json';
const catalog = 'VG/VGカードリスト/cards_data.json';

function dataFor(schema, ids) {
  const rows = ids.map(id => ({[schema.key]: id, title: id}));
  if (schema.game) return {game: schema.game, kind: schema.kind, records: rows};
  return schema.field ? {[schema.field]: rows} : rows;
}

async function test(workspace, origin) {
  const api = relative => origin + '/__publish-json/' + encodeURI(relative);
  const send = (relative, body, revision, site = origin) => fetch(api(relative), {
    method: 'PUT', headers: {'Content-Type': 'application/json', 'If-Match': revision, Origin: site}, body
  });
  const enabled = await fetch(origin + '/__publish-json');
  assert.equal(enabled.status, 204);
  assert.equal(enabled.headers.get('X-TCG-JSON-Publish'), '1');
  assert.match(await (await fetch(origin + '/top.html')).text(), /href="\/VG\/"/);

  for (const [relative, schema] of targets) {
    const realFile = await fs.stat(path.join(source, relative));
    assert.ok(realFile.isFile(), relative);
    const file = path.join(workspace, relative);
    await fs.mkdir(path.dirname(file), {recursive: true});
    await fs.writeFile(file, JSON.stringify(dataFor(schema, ['existing'])));
    const old = await fetch(api(relative));
    assert.equal(old.status, 200, relative);
    assert.deepEqual(await old.json(), dataFor(schema, ['existing']), relative);
    const next = dataFor(schema, ['existing', 'added']);
    assert.equal((await send(relative, JSON.stringify(next), old.headers.get('ETag'))).status, 204, relative);
    assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), next, relative);
    assert.deepEqual(await (await fetch(origin + '/' + encodeURI(relative))).json(), next, relative);
    assert.equal((await send(relative, JSON.stringify(next), old.headers.get('ETag'))).status, 409, relative);
  }

  const existing = await fetch(api(target));
  const original = await existing.text();
  const revision = existing.headers.get('ETag');
  assert.equal((await send(target, original, revision, 'https://example.com')).status, 403);
  assert.equal((await send(target, '{broken', revision)).status, 422);
  assert.equal((await send(target.replace('DM-decks_data.json', 'other.json'), original, revision)).status, 404);
  assert.equal(await fs.readFile(path.join(workspace, target), 'utf8'), original);
  assert.equal((await send(target, original, revision)).status, 204, '有効なJSONを連続して更新できる');

  const catalogFile = path.join(workspace, catalog);
  const old = await fetch(api(catalog));
  const cards = await old.text();
  assert.equal((await send(catalog, '[]', old.headers.get('ETag'))).status, 422);
  assert.equal(await fs.readFile(catalogFile, 'utf8'), cards);

  await fs.writeFile(catalogFile, '{broken');
  const broken = await fetch(api(catalog));
  assert.equal(await broken.text(), '{broken');
  assert.equal((await send(catalog, cards, broken.headers.get('ETag'))).status, 409);
  assert.equal(await fs.readFile(catalogFile, 'utf8'), '{broken');
}

(async () => {
  const temp = await fs.realpath(os.tmpdir());
  const workspace = await fs.mkdtemp(path.join(temp, 'tcg-preview-test-'));
  const server = createPreview(workspace).listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    await test(workspace, 'http://127.0.0.1:' + server.address().port);
    console.log(`PASS: ${targets.size}件の既存JSONへ正しく上書きし、公開URLから再読込できる`);
  } finally {
    await new Promise(resolve => server.close(resolve));
    if (path.dirname(workspace) === temp && path.basename(workspace).startsWith('tcg-preview-test-')) {
      await fs.rm(workspace, {recursive: true, force: true});
    }
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
