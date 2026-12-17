const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash, randomUUID} = require('node:crypto');
const {execFile} = require('node:child_process');
const {setTimeout: delay} = require('node:timers/promises');
const {promisify} = require('node:util');

const endpoint = '/__publish-json';
const limit = 256 * 1024 * 1024;
const targets = new Map([
  ['VG/VGカードリスト/cards_data.json', {key: 'cardId', cards: true, split: true}],
  ['VG/VGデッキ作成/VG-decks_data.json', {key: 'id'}],
  ['VG/VGデッキ作成/VG-registered-recipes.json', {field: 'recipes', key: 'recipeId', split: true}],
  ['VG/VGデッキ作成/VG-trial-decks.json', {field: 'decks', key: 'id'}],
  ['VG/VGデッキ作成/VG-trigger-sets.json', {field: 'sets', key: 'name'}],
  ['VG/VGミッションファイト/learn-decks.json', {field: 'decks', key: 'id', legacyArray: true}],
  ['VG/VGミッションファイト/missions.json', {field: 'missions', key: 'id'}],
  ['VG/VGミッションファイト/ability-terms.json', {key: 'name'}],
  ['VG/VGミッションファイト/ability-blocks.json', {key: 'text'}],
  ['DM/DMカードリスト/DM-cards_data.json', {key: 'cardId', cards: true, split: true}],
  ['DM/DMデッキ作成/DM-decks_data.json', {key: 'id'}],
  ['DM/DMデッキ作成/DM-registered-recipes.json', {field: 'recipes', key: 'recipeId', split: true}],
  ['DM/DMファイト/DM-missions.json', {field: 'missions', key: 'id'}],
  ['DM/DMファイト/DM-ability-terms.json', {key: 'name', cardTerms: true}]
]);
for (const game of ['WS', 'YGO', 'PKM']) {
  for (const [kind, directory, name] of [
    ['cards', 'カードリスト', 'cards_data'], ['products', '商品別フォルダ', 'products'],
    ['decks', 'デッキ作成', 'decks_data'], ['recipes', 'デッキ作成', 'registered-recipes'],
    ['missions', 'ファイト', 'missions'], ['terms', 'ファイト', 'ability-terms']
  ]) {
    targets.set(`${game}/${game}${directory}/${game}-${name}.json`, {game, kind, field: 'records', key: 'id'});
  }
}

const revision = bytes => '"' + createHash('sha256').update(bytes).digest('hex') + '"';
const error = (status, message) => Object.assign(new Error(message), {status});
const jsonHeaders = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'};
const runFile = promisify(execFile);
const windowsReplace = `
  $ErrorActionPreference = 'Stop'
  $currentHash = (Get-FileHash -LiteralPath $env:TCG_PUBLISH_TARGET -Algorithm SHA256).Hash
  if ($currentHash -ne $env:TCG_PUBLISH_HASH) { exit 3 }
  [System.IO.File]::Replace($env:TCG_PUBLISH_TEMP, $env:TCG_PUBLISH_TARGET, [System.Management.Automation.Language.NullString]::Value)
`;

async function replaceFile(temporary, file, expected) {
  try {
    await fs.rename(temporary, file);
  } catch (err) {
    if (process.platform !== 'win32' || !['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
    try {
      await runFile(path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
        ['-NoProfile', '-NonInteractive', '-Command', windowsReplace], {
          env: {...process.env, TCG_PUBLISH_TEMP: temporary, TCG_PUBLISH_TARGET: file, TCG_PUBLISH_HASH: expected.slice(1, -1)},
          timeout: 15000,
          windowsHide: true
        });
    } catch (replacementError) {
      if (replacementError.code === 3) throw error(409, '保存先が更新されました。もう一度保存してください。');
      throw err;
    }
  }
}

function validate(bytes, schema, existing = false) {
  const status = existing ? 409 : 422;
  let data;
  try { data = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, '')); }
  catch { throw error(status, existing ? '保存先のJSONが空か、壊れています。' : '書き出しデータが有効なJSONではありません。'); }
  if (existing && schema.split && data?.format === 'card-catalog-parts-v1' &&
      data.field === schema.field && Number.isSafeInteger(data.count) && data.count >= 0 &&
      Array.isArray(data.parts) && data.parts.length) return data.count;
  const rows = schema.field && !(existing && schema.legacyArray && Array.isArray(data)) ? data?.[schema.field] : data;
  if (schema.game && (data?.game !== schema.game || data?.kind !== schema.kind) || !Array.isArray(rows)) {
    throw error(status, '保存するデータのタイトルまたは種類が一致しません。');
  }
  const keys = new Set();
  for (const row of rows) {
    const value = row?.[schema.key];
    const id = schema.cardTerms ? JSON.stringify([row?.cardId || '', value]) : value;
    if (typeof value !== 'string' || !value.trim() || keys.has(id)) {
      throw error(status, 'IDのない行または重複した行があります。');
    }
    keys.add(id);
  }
  return rows.length;
}

function createJsonPublication(workspace) {
  const active = new Set();

  async function locate(relative) {
    const root = await fs.realpath(workspace);
    const file = path.join(root, relative);
    const resolved = await fs.realpath(file);
    if (path.relative(root, resolved) !== path.relative(root, file) || !(await fs.stat(file)).isFile()) {
      throw error(409, '保存先が指定されたプロジェクトのJSONファイルと一致しません。');
    }
    return file;
  }

  async function handle(req, res, pathname) {
    const origin = `http://${req.headers.host}`;
    const port = req.socket.localPort;
    if (![`http://127.0.0.1:${port}`, `http://localhost:${port}`].includes(origin) ||
        (req.headers.origin && req.headers.origin !== origin) ||
        ['cross-site', 'same-site'].includes(req.headers['sec-fetch-site'])) {
      throw error(403, 'ローカル確認ページから保存してください。');
    }
    if (req.method === 'GET' && pathname === endpoint) {
      res.writeHead(204, {'X-TCG-JSON-Publish': '1', 'Cache-Control': 'no-store'}).end();
      return;
    }
    const relative = pathname.slice(endpoint.length + 1);
    const schema = targets.get(relative);
    if (!schema) throw error(404, 'このファイルは公開JSONの保存先として登録されていません。');
    if (req.method === 'GET') {
      const current = await fs.readFile(await locate(relative));
      res.writeHead(200, {...jsonHeaders, ETag: revision(current), 'Content-Length': current.length}).end(current);
      return;
    }
    if (req.method !== 'PUT') throw error(405, '保存操作が正しくありません。');
    if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') {
      throw error(403, 'ローカル確認ページから保存してください。');
    }
    const expected = req.headers['if-match'];
    if (!/^"[a-f0-9]{64}"$/.test(expected || '')) throw error(428, '先に保存先のJSONを読み込んでください。');
    if (Number(req.headers['content-length']) > limit) throw error(413, 'JSONのサイズが保存上限を超えています。');
    if (active.has(relative)) throw error(409, 'このファイルは保存中です。処理が終わってからもう一度保存してください。');

    active.add(relative);
    let temporary;
    try {
      const file = await locate(relative);
      const chunks = [];
      let size = 0;
      for await (const chunk of req.iterator({destroyOnReturn: false})) {
        size += chunk.length;
        if (size > limit) throw error(413, 'JSONのサイズが保存上限を超えています。');
        chunks.push(chunk);
      }
      const next = Buffer.concat(chunks, size);
      const nextCount = validate(next, schema);
      const original = await fs.readFile(file);
      if (revision(original) !== expected) throw error(409, '保存先が更新されました。もう一度保存してください。');
      const previousCount = validate(original, schema, true);
      if ((schema.cards || schema.kind === 'cards') && previousCount && !nextCount) {
        throw error(422, 'カードが0件になるため上書きを中止しました。');
      }
      if (next.equals(original)) {
        res.writeHead(204, {'Cache-Control': 'no-store'}).end();
        return;
      }
      temporary = path.join(path.dirname(file), '.' + randomUUID() + '.tmp');
      await fs.writeFile(temporary, next, {flag: 'wx', flush: true});
      for (let attempt = 0; ; attempt++) {
        // 再試行中に別のアプリで更新されたファイルも保護する。
        if (revision(await fs.readFile(await locate(relative))) !== expected) {
          throw error(409, '保存先が更新されました。もう一度保存してください。');
        }
        try {
          await replaceFile(temporary, file, expected);
          break;
        } catch (err) {
          if (!['EPERM', 'EACCES', 'EBUSY'].includes(err.code)) throw err;
          if (attempt === 2) {
            throw error(409, '保存先のファイルが使用中か、書き込みが制限されています。元のJSONを保護したまま保存を中止しました。');
          }
          await delay(150 * (attempt + 1));
        }
      }
      res.writeHead(204, {'Cache-Control': 'no-store'}).end();
    } finally {
      if (temporary) await fs.unlink(temporary).catch(() => {});
      active.delete(relative);
    }
  }

  return (req, res, pathname) => {
    if (pathname !== endpoint && !pathname.startsWith(endpoint + '/')) return false;
    handle(req, res, pathname).catch(err => {
      const status = err.status || (err.code === 'ENOENT' ? 404 : 500);
      if (status === 500) console.error('JSONの保存に失敗しました。', err.code || err.name, err.syscall || err.message);
      const message = err.status ? err.message : status === 404
        ? '保存先のJSONファイルが見つかりません。'
        : 'JSONを保存できませんでした。ファイルの使用状況や書き込み権限を確認してください。';
      req.resume();
      res.writeHead(status, jsonHeaders).end(JSON.stringify({message}));
    });
    return true;
  };
}

module.exports = {createJsonPublication, targets};
