const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');

const productFolder = 'VG商品別フォルダ';
const manifest = 'VG-card-images.json';
const productPrefix = '../' + productFolder + '/';
const imagePath = file => file.split(path.sep).map(encodeURIComponent).join('/');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function productImages(directory) {
  const entries = await fs.readdir(directory, {recursive: true, withFileTypes: true});
  return entries
    .filter(entry => entry.isFile() && /\.webp$/i.test(entry.name))
    .map(entry => path.relative(directory, path.join(entry.parentPath, entry.name)))
    .sort();
}

async function createProductImageIndex(directory, name) {
  const index = Object.create(null);
  for (const file of await productImages(directory)) {
    const filename = path.basename(file);
    if (name !== undefined && filename !== name) continue;
    (index[filename] ??= []).push(imagePath(file));
  }
  return index;
}

function referenceFile(reference) {
  const segments = reference.slice(productPrefix.length).split('/').map(decodeURIComponent);
  if (segments.some(part => !part || part === '.' || part === '..' || /[/\\:\x00]/.test(part)) ||
      !/\.webp$/i.test(segments.at(-1))) {
    throw Error('商品別フォルダの画像パスが不正です。 ' + reference);
  }
  return path.join(...segments);
}

async function storeImage(directory, relative, bytes) {
  const file = path.join(directory, relative);
  await fs.mkdir(path.dirname(file), {recursive: true});
  try {
    await fs.writeFile(file, bytes, {flag: 'wx'});
  } catch (error) {
    if (error.code !== 'EEXIST' || !bytes.equals(await fs.readFile(file))) throw error;
  }
}

async function prepareVanguardCardImages(cards, sourceFile, destinationFile) {
  const sourceCards = path.dirname(sourceFile);
  const source = path.resolve(sourceCards, '..', productFolder);
  const destination = path.resolve(path.dirname(destinationFile), '..', productFolder);
  const staged = new Set();
  const embedded = 'data:image/webp;base64,';
  let imagesByHash;
  let changed = 0;

  for (const card of cards) {
    const image = card.image;
    if (typeof image !== 'string') continue;
    if (image.startsWith(productPrefix)) {
      const relative = referenceFile(image);
      if (!staged.has(relative)) {
        const file = path.join(source, relative);
        if (source === destination) await fs.access(file);
        else await storeImage(destination, relative, await fs.readFile(file));
        staged.add(relative);
      }
      continue;
    }
    const legacy = /^cards_data\.images\/[a-f0-9]{64}\.webp$/.test(image);
    if (!legacy && !image.startsWith(embedded)) continue;
    const bytes = legacy ? await fs.readFile(path.join(sourceCards, image))
      : Buffer.from(image.slice(embedded.length), 'base64');
    if (bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP') {
      throw Error('カード画像を読み込めません。 ' + card.cardId);
    }
    if (!imagesByHash) {
      imagesByHash = new Map();
      for (const relative of await productImages(source)) {
        const digest = hash(await fs.readFile(path.join(source, relative)));
        if (!imagesByHash.has(digest)) imagesByHash.set(digest, relative);
      }
    }
    const digest = hash(bytes);
    const relative = imagesByHash.get(digest);
    if (!relative) {
      if (legacy) {
        card.image = embedded + bytes.toString('base64');
        changed++;
      }
      continue;
    }
    if (source !== destination && !staged.has(relative)) {
      await storeImage(destination, relative, bytes);
      staged.add(relative);
    }
    card.image = productPrefix + imagePath(relative);
    card.imageSourceHash = digest;
    changed++;
  }
  return changed;
}

async function writeProductImageIndex(directory) {
  const index = await createProductImageIndex(directory);
  await fs.writeFile(path.join(directory, manifest), JSON.stringify(index) + '\n');
}

module.exports = {productFolder, manifest, createProductImageIndex, prepareVanguardCardImages, writeProductImageIndex};
