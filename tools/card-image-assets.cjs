const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash, randomUUID } = require('node:crypto');
const { productFolder, prepareVanguardCardImages, writeProductImageIndex } = require('./vg-card-images.cjs');

const prefix = 'data:image/webp;base64,';
const hash = content => createHash('sha256').update(content).digest('hex');

// カードJSONと同じフォルダに画像を配置し、同じ画像は1ファイルだけにする。
async function prepareCardImages(cards, sourceFile, destinationFile) {
  const source = path.dirname(sourceFile);
  const destination = path.dirname(destinationFile);
  const folder = path.basename(destinationFile, '.json') + '.images';
  const assets = path.join(destination, folder);
  const saved = new Set();
  let changed = 0;
  await fs.mkdir(assets, {recursive: true});
  for (const card of cards) {
    for (const side of [card, card.sideA, card.sideB]) {
      const image = side?.image;
      if (typeof image !== 'string') continue;
      const inline = image.startsWith(prefix);
      const existing = inline ? undefined : image.match(/^([^/]+)\/([a-f0-9]{64}\.webp)$/);
      const reference = existing?.[1] === folder;
      if (!inline && !reference) continue;
      if (reference && source === destination) {
        await fs.access(path.join(source, image));
        continue;
      }
      const data = inline ? Buffer.from(image.slice(prefix.length), 'base64') : await fs.readFile(path.join(source, image));
      if (data.toString('ascii', 0, 4) !== 'RIFF' || data.toString('ascii', 8, 12) !== 'WEBP') {
        throw Error('WebP画像を読み込めませんでした。 ' + card.cardId);
      }
      const filename = hash(data) + '.webp';
      if (reference && filename !== existing[2]) throw Error('画像の内容がファイル名と一致しません。 ' + image);
      const asset = path.join(assets, filename);
      if (!saved.has(filename)) {
        try {
          await fs.writeFile(asset, data, {flag: 'wx'});
        } catch (error) {
          if (error.code !== 'EEXIST' || hash(await fs.readFile(asset)) !== hash(data)) throw error;
        }
        saved.add(filename);
      }
      side.image = folder + '/' + filename;
      if (inline) changed++;
    }
  }
  return changed;
}

async function replaceJSON(file, data, oldStat) {
  const staging = file + '.' + randomUUID() + '.tmp';
  await fs.writeFile(staging, data, {flag: 'wx'});
  try {
    const current = await fs.stat(file);
    if (current.size !== oldStat.size || current.mtimeMs !== oldStat.mtimeMs) {
      throw Error('変換中にJSONが更新されました。 ' + file);
    }
    try {
      await fs.rename(staging, file);
    } catch (error) {
      if (error.code !== 'EPERM') throw error;
      // Windowsでは、既存ファイルへのリネームが拒否される場合がある。
      await fs.copyFile(staging, file);
      if (hash(await fs.readFile(file)) !== hash(data)) throw Error('書き込んだJSONが一致しません。 ' + file);
    }
  } finally {
    await fs.unlink(staging).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

async function externalizeCatalog(file, prepare = prepareCardImages) {
  const oldStat = await fs.stat(file);
  const read = async name => JSON.parse((await fs.readFile(name, 'utf8')).replace(/^\uFEFF/, ''));
  const data = await read(file);
  const encode = rows => '[' + rows.map(row => JSON.stringify(row)).join(',\n') + ']\n';
  let changed = 0;
  if (Array.isArray(data)) {
    changed = await prepare(data, file, file);
    if (changed) await replaceJSON(file, encode(data), oldStat);
  } else {
    if (data.format !== 'card-catalog-parts-v1' || data.groupBy !== 'set' || !Array.isArray(data.parts)) {
      throw Error('カードJSONの形式が不正です。 ' + file);
    }
    const parent = path.dirname(file);
    const partFolder = path.basename(file, '.json') + '.parts';
    const parts = [];
    for (const part of data.parts) {
      const [folder, name, extra] = part.split('/');
      if (folder !== partFolder || extra !== undefined || !/^[^/\\:%?#]+-\d+-[a-f0-9]+\.json$/.test(name)) {
        throw Error('分割ファイル名が不正です。 ' + part);
      }
      const batch = await read(path.join(parent, part));
      if (!Array.isArray(batch)) throw Error('分割カードJSONの形式が不正です。 ' + part);
      const count = await prepare(batch, file, file);
      if (!count) {
        parts.push(part);
        continue;
      }
      changed += count;
      const text = encode(batch);
      const next = part.replace(/-[a-f0-9]+\.json$/, '-' + hash(text).slice(0, 16) + '.json');
      await fs.writeFile(path.join(parent, next), text);
      parts.push(next);
    }
    if (changed) await replaceJSON(file, JSON.stringify({...data, parts}, null, 2) + '\n', oldStat);
  }
  const size = (await fs.stat(file)).size;
  console.log(path.basename(file) + ' ' + changed + '点の画像を別ファイルに保存、JSONは ' + size + ' バイト');
}

async function externalizeVanguardCatalog(root) {
  const vanguard = path.join(root, 'ヴァンガード');
  await externalizeCatalog(path.join(vanguard, 'VGカードリスト', 'cards_data.json'), prepareVanguardCardImages);
  await writeProductImageIndex(path.join(vanguard, productFolder));
}

module.exports = { prepareCardImages, externalizeVanguardCatalog };
if (require.main === module) {
  (async () => {
    const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
    await externalizeVanguardCatalog(root);
    await externalizeCatalog(path.join(root, 'デュエル・マスターズ/DMカードリスト/DM-cards_data.json'));
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
