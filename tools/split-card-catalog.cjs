const fs = require('node:fs/promises');
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');
const { homedir } = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { prepareCardImages } = require('./card-image-assets.cjs');
const { prepareVanguardCardImages } = require('./vg-card-images.cjs');

const root = path.resolve(__dirname, '..');
const sources = [
  ['ヴァンガード/VGカードリスト/cards_data.json', 'set', id => id.split('/')[0].trim()],
  ['デュエル・マスターズ/DMカードリスト/DM-cards_data.json', 'set',
    id => (id.trim().match(/^[^\s/]+/)?.[0] || '').toUpperCase().replace(/-/g, '')],
  ['ヴァンガード/VGデッキ作成/VG-registered-recipes.json', 'character'],
  ['デュエル・マスターズ/DMデッキ作成/DM-registered-recipes.json', 'character']
];
const maxBytes = 75_000_000;
const format = 'card-catalog-parts-v1';

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function readCatalog(file, index = readJson(file)) {
  if (index?.format !== format) return index;
  const parent = path.dirname(file);
  const folder = path.basename(file, '.json') + '.parts';
  const rows = [];
  if (!Array.isArray(index.parts) || !index.parts.length ||
      new Set(index.parts).size !== index.parts.length ||
      (index.field !== undefined && index.field !== 'recipes')) {
    throw Error(file + ' の分割一覧が不正です。');
  }
  for (const part of index.parts) {
    const [dir, name, extra] = String(part).split('/');
    if (dir !== folder || extra !== undefined || !name ||
        !/^[^/\\:%?#]+-\d+-[a-f0-9]+\.json$/.test(name)) {
      throw Error(file + ' の分割ファイル名が不正です。');
    }
    const batch = readJson(path.join(parent, dir, name));
    if (!Array.isArray(batch)) throw Error(part + ' のデータ形式が不正です。');
    for (const row of batch) rows.push(row);
  }
  if (rows.length !== index.count) throw Error(file + ' の件数が一致しません。');
  if (index.order !== undefined && (!Array.isArray(index.order) || index.order.length !== rows.length ||
      new Set(index.order).size !== rows.length ||
      index.order.some(i => !Number.isSafeInteger(i) || i < 0 || i >= rows.length))) {
    throw Error(file + ' の順序が不正です。');
  }
  const ordered = index.order ? index.order.map(i => rows[i]) : rows;
  return index.field === 'recipes' ? {...index.metadata, recipes: ordered} : ordered;
}

function downloadsFolder() {
  if (process.platform === 'win32') {
    const command = [
      '[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)',
      "$key = Get-Item -LiteralPath 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\User Shell Folders'",
      "[Console]::Write($key.GetValue('{374DE290-123F-4565-9164-39C4925E467B}', ''))"
    ].join('\n');
    const folder = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', command],
      {encoding: 'utf8', windowsHide: true}).trim();
    if (folder) return folder;
  }
  return path.join(homedir(), 'Downloads');
}

async function split(output, relative, groupBy, getSet) {
  const file = path.join(output, relative);
  const data = readCatalog(path.join(root, relative));
  const isRecipe = groupBy === 'character';
  const {recipes, ...metadata} = isRecipe ? data ?? {} : {};
  const rows = isRecipe ? recipes : data;
  const key = isRecipe ? 'character' : 'cardId';
  if (!Array.isArray(rows) || rows.some(row => typeof row?.[key] !== 'string')) {
    throw Error(relative + ' を書き出せません。必要な項目 ' + key + ' がありません。');
  }
  const parent = path.dirname(file);
  await fs.mkdir(parent, {recursive: true});
  if (!isRecipe) {
    const prepare = relative === sources[0][0] ? prepareVanguardCardImages : prepareCardImages;
    await prepare(rows, path.join(root, relative), file);
  }
  if (!rows.length) {
    await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
    console.log(relative + ' → 0件のJSONを書き出しました。');
    return;
  }
  const groups = new Map();
  rows.forEach((row, i) => {
    const group = isRecipe ? row.character.trim() || 'キャラ未設定' : getSet(row.cardId) || '収録弾不明';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(i);
  });
  const folderName = path.basename(file, '.json') + '.parts';
  await fs.mkdir(path.join(parent, folderName), {recursive:true});
  const parts = [];
  const order = new Array(rows.length);
  let offset = 0;
  for (const [group, indexes] of groups) {
    const label = group.replace(/[<>:"/\\|?*%#\x00-\x1f]/g, '_').slice(0, 80);
    let number = 0;
    let batch = [];
    let bytes = 3; // 角括弧と末尾の改行
    async function flush() {
      const text = '[' + batch.join(',\n') + ']\n';
      const digest = createHash('sha256').update(text).digest('hex').slice(0, 16);
      const filename = label + '-' + String(++number).padStart(3, '0') + '-' + digest + '.json';
      const part = folderName + '/' + filename;
      await fs.writeFile(path.join(parent, part), text, 'utf8');
      parts.push(part);
      batch = [];
      bytes = 3;
    }
    for (const i of indexes) {
      const text = JSON.stringify(rows[i]);
      const length = Buffer.byteLength(text);
      if (length + 3 > maxBytes) throw Error('1件分のデータが分割上限を超えています。 ' + group);
      if (batch.length && bytes + length + 2 > maxBytes) await flush();
      bytes += length + (batch.length ? 2 : 0);
      batch.push(text);
      order[i] = offset++;
    }
    await flush();
  }
  // 分割版で使う一覧を、分割ファイルと同じフォルダ構成で書き出す。
  const descriptor = {format, groupBy, count: rows.length, parts, order};
  if (isRecipe) Object.assign(descriptor, {field: 'recipes', metadata});
  await fs.writeFile(file, JSON.stringify(descriptor, null, 2) + '\n', 'utf8');
  console.log(relative + ' → ' + rows.length + '件・' + groups.size + 'グループを' + parts.length + 'ファイルに分割');
}

module.exports = readCatalog;

if (require.main === module) (async () => {
  const downloads = await fs.realpath(downloadsFolder());
  const working = await fs.mkdtemp(path.join(downloads, '作成中-分割JSON-'));
  for (const source of sources) await split(working, ...source);
  const output = path.join(downloads, path.basename(working).replace(/^作成中-/, ''));
  // 完成した書き出しだけを、分割版へコピーするための名前で表示する。
  if (path.dirname(await fs.realpath(working)) !== downloads) throw Error('出力先のフォルダを確認できません。');
  await fs.rename(working, output);
  console.log('\n書き出し先: ' + output);
  console.log('この中の「ヴァンガード」「デュエル・マスターズ」を分割データ版のルートにコピーして上書きしてください。');
})().catch(error => {
  console.error('分割JSONを書き出せませんでした。 ' + error.message);
  process.exitCode = 1;
});
