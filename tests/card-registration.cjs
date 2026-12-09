// 実行: node tests/card-registration.cjs （playwrightを利用）
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  try {
    res.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript; charset=utf-8' : file.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8');
    res.end(fs.readFileSync(file));
  } catch { res.writeHead(404); res.end(); }
});
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5WQAAAAASUVORK5CYII=', 'base64');
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage(); // ユーザーのブラウザデータを使わない。
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    let accept = true;
    const messages = [];
    page.on('dialog', async dialog => {
      messages.push(dialog.message());
      if (dialog.type() === 'confirm' && !accept) await dialog.dismiss();
      else await dialog.accept();
    });
    const base = 'http://127.0.0.1:' + server.address().port;
    const dm = '/デュエル・マスターズ/DMカードリスト/register.html';
    const vg = '/ヴァンガード/VGカードリスト/register.html';
    await page.goto(base + dm);
    const cards = () => page.evaluate(() => getAllCards());
    async function fill(id, civilization = '火', form = '通常') {
      await page.locator('#cardId').fill(id);
      await page.locator('.card-type-button').first().click();
      await page.locator('.card-form-button[data-value="' + form + '"]').click();
      for (const side of form === '通常' ? ['A'] : ['A', 'B']) {
        if (side === 'B') await page.locator('#cardTypeButtonsB .card-type-button').first().click();
        for (const [key, value] of Object.entries({ name: 'テスト' + side, furigana: 'フリガナ' + side, cost: '0', power: '1000', race: 'テスト種族', effect: 'テスト効果' })) {
          const id = side === 'A' && ['name', 'furigana', 'cost'].includes(key) ? key : key + side;
          await page.locator('#' + id).fill(value);
        }
        if (side === 'A' && await page.locator('#rarityA').isEnabled()) await page.locator('#rarityA').selectOption('C');
        await page.locator('.civilization-button-' + side.toLowerCase() + '[data-value="' + civilization + '"]').click();
        if (side === 'A' || form === '裏表') await page.locator(side === 'A' ? '#image' : '#imageB').setInputFiles({ name: 'test.png', mimeType: 'image/png', buffer: png });
      }
    }
    async function save(button = '#registerButton') {
      await page.locator(button).click();
      await page.waitForFunction(() => !saving);
    }
    await fill('DM-test-1');
    const rarityLock = page.locator('.rarity-lock');
    await rarityLock.click();
    await save();
    assert.equal(await page.locator('#rarityA').inputValue(), 'C');
    assert.equal(await page.locator('#rarityA').isDisabled(), true);
    assert.equal((await cards())[0].sideA.furigana, 'フリガナA');
    assert.equal(await page.locator('#furigana').inputValue(), '');
    assert.equal(await page.locator('#nameA, #imageA, #costA, #furiganaA').count(), 0);
    await fill('DM-test-2', '水'); await save();
    assert.equal((await cards()).length, 2);
    assert.deepEqual((await cards())[1].sideA.civilization, ['水']);
    assert.equal((await cards())[1].sideA.rarity, 'C');
    await rarityLock.click();
    assert.equal(await page.locator('#rarityA').isEnabled(), true);
    await rarityLock.click();
    await page.reload();
    assert.equal(await rarityLock.getAttribute('aria-pressed'), 'false');
    assert.equal(await page.locator('#rarityA').isEnabled(), true);
    console.log('PASS consecutive registration and civilization reset');
    await page.locator('#overwriteCardId').fill('DM-test-1');
    await page.locator('#loadOverwriteButton').click();
    await page.waitForFunction(() => !!editingCard);
    const original = (await cards())[0];
    assert.equal(await page.locator('#furigana').inputValue(), 'フリガナA');
    await page.locator('#name').fill('更新');
    accept = false; await save('#overwriteButton');
    assert.equal((await cards())[0].sideA.name, original.sideA.name);
    accept = true; await save('#overwriteButton');
    assert.equal((await cards())[0].sideA.name, '更新');
    assert.equal((await cards())[0].sideA.image, original.sideA.image);
    assert.equal(await page.locator('#overwriteButton').isDisabled(), true);
    console.log('PASS overwrite cancellation, update, image retention and reset');
    await fill('DM-test-1');
    accept = false; await save();
    assert.equal((await cards())[0].sideA.name, '更新');
    accept = true; await save();
    assert.equal((await cards()).length, 2);
    await fill('DM-twin', '火', 'ツインインパクト'); await save();
    await fill('DM-double', '光', '裏表'); await save();
    assert.ok((await cards()).find(c => c.cardId === 'DM-double').sideB.image);
    assert.equal((await cards()).find(c => c.cardId === 'DM-twin').sideB.furigana, 'フリガナB');
    console.log('PASS duplicate confirmation, twin and double-sided cards');
    // JSONインポートは既存カードを上書きせず、ファイル内重複もスキップする。
    async function upload(data) {
      await page.locator('#importJsonInput').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
      await page.waitForFunction(() => !document.getElementById('importJsonInput').disabled && !document.getElementById('importJsonInput').value);
    }
    const current = await cards();
    const imported = { ...current[0], cardId: 'DM-import', extra: 'keep', sideA: { ...current[0].sideA, custom: 'keep' } };
    await upload([current[0], imported, imported, null]);
    assert.equal((await cards()).length, 5);
    await page.locator('#overwriteCardId').fill('DM-import');
    await page.locator('#loadOverwriteButton').click();
    await page.waitForFunction(() => editingCard && editingCard.cardId === 'DM-import');
    await save('#overwriteButton');
    const kept = (await cards()).find(c => c.cardId === 'DM-import');
    assert.equal(kept.extra, 'keep'); assert.equal(kept.sideA.custom, 'keep');
    await upload([{ cardId: 'VG-wrong', nation: ['ドラゴンエンパイア'], grade: '3' }]);
    assert.equal((await cards()).length, 5);
    assert.ok(messages.at(-1).includes('このゲーム'));
    await upload({ invalid: true });
    assert.equal((await cards()).length, 5);
    // 保存ダイアログの書き込み先はテスト用メモリに置換する。
    await page.evaluate(() => {
      window.showSaveFilePicker = async options => {
        window.exportName = options.suggestedName;
        return { name: options.suggestedName, createWritable: async () => ({ write: async text => { window.exported = text; }, close: async () => {} }) };
      };
    });
    await page.locator('#exportJsonButton').click();
    await page.waitForFunction(() => !!window.exported);
    assert.equal(await page.evaluate(() => window.exportName), 'DM-cards_data.json');
    assert.equal(await page.evaluate(() => JSON.parse(window.exported).length), 5);
    console.log('PASS JSON merge, format validation, game isolation, extra-field preservation and DM export');
    await page.goto(base + '/デュエル・マスターズ/DMカードリスト/DM-list.html');
    await page.waitForSelector('#cardList img');
    assert.equal(await page.locator('#cardList .card-furigana').count(), 0);
    await page.locator('#cardList img').first().click();
    assert.equal(await page.locator('#modalName .card-furigana').textContent(), '(フリガナA/フリガナB)');
    await page.locator('.close-button').click();
    await page.locator('#keyword').fill('フリガナB');
    await page.locator('#searchButton').click();
    // 裏表・ツインインパクトに加え、裏表を複製したインポートカードも対象。
    assert.equal(await page.locator('#cardList img').count(), 3);
    await page.locator('#cardList img').first().click();
    assert.ok((await page.locator('#modalName').textContent()).includes('/フリガナB)'));
    console.log('PASS furigana registration, edit/reset, list/modal display and B-side keyword search');
    await page.goto(base + vg);
    await page.waitForFunction(() => !!db);
    const vgCard = { cardId: 'VG-test', name: 'VGテスト', nation: ['ドラゴンエンパイア'], grade: '3' };
    await upload([vgCard]);
    await upload([imported]);
    assert.ok(messages.at(-1).includes('このゲーム'));
    await page.evaluate(() => { delete window.showSaveFilePicker; });
    const downloadPromise = page.waitForEvent('download');
    await page.locator('#exportJsonButton').click();
    const download = await downloadPromise;
    assert.equal(download.suggestedFilename(), 'cards_data.json');
    assert.deepEqual(JSON.parse(fs.readFileSync(await download.path(), 'utf8')), [vgCard]);
    await page.goto(base + dm);
    assert.equal((await cards()).length, 5);
    const legacy = { cardId: 'DM-legacy', name: '旧形式', cost: 0, power: 1000,
      civilization: ['火'], race: '種族', rarity: 'C', effect: '効果',
      cardTypes: ['クリーチャー'], image: original.sideA.image, extra: 'preserve' };
    await upload([legacy]);
    await page.locator('#overwriteCardId').fill('DM-legacy');
    await page.locator('#loadOverwriteButton').click();
    await page.waitForFunction(() => editingCard && editingCard.cardId === 'DM-legacy');
    assert.equal(await page.locator('#cost').inputValue(), '0');
    await page.locator('#cardId').fill('DM-other');
    await save('#overwriteButton');
    assert.equal((await cards()).length, 6);
    assert.ok(messages.at(-1).includes('カード番号を変更'));
    await page.locator('#cardId').fill('DM-legacy');
    await save('#overwriteButton');
    const legacySaved = (await cards()).find(c => c.cardId === 'DM-legacy');
    assert.equal(legacySaved.sideA.image, legacy.image);
    assert.equal(legacySaved.extra, 'preserve');
    await page.evaluate(() => {
      window.wroteWrongFile = false;
      window.showSaveFilePicker = async () => ({ name: 'cards_data.json', createWritable: async () => { window.wroteWrongFile = true; } });
    });
    await page.locator('#exportJsonButton').click();
    await page.waitForFunction(() => !document.getElementById('exportJsonButton').disabled);
    assert.equal(await page.evaluate(() => window.wroteWrongFile), false);
    assert.ok(messages.at(-1).includes('別ゲーム'));
    assert.deepEqual(errors, []);
    console.log('PASS Vanguard import/export, fallback download, database isolation, legacy editing, wrong-file protection and no page errors');
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
