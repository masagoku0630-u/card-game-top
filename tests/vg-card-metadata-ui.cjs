const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE
  || 'C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const root = path.resolve('.');
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=';
const existing = {
  cardId: 'V-TEST/001', name: '既存カード', furigana: 'キゾンカード', grade: '3', cardType: 'ノーマルユニット',
  nation: ['なし'], clan: 'ロイヤルパラディン', power: '13000', shield: '0', race: 'ヒューマン', triggerType: 'なし',
  rarity: 'RRR', effect: 'テスト用の効果', image, regulations: ['V', 'P'], imaginaryGift: 'フォース', personaRideIcon: false
};
const noClan = { ...existing, cardId: 'D-TEST/002', name: '国家のみ', nation: ['ケテルサンクチュアリ'],
  clan: 'なし', regulations: ['D', 'P'], imaginaryGift: '', personaRideIcon: true };

(async () => {
  const server = http.createServer(async (req, res) => {
    try {
      const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
      if (!file.startsWith(root + path.sep)) throw Error('invalid path');
      const ext = path.extname(file);
      const type = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.json': 'application/json' }[ext];
      const data = file.endsWith('cards_data.json') ? JSON.stringify([existing, noClan])
        : await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': type || 'application/octet-stream' });
      res.end(data);
    } catch {
      res.writeHead(404);
      res.end();
    }
  }).listen(0,'127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    browser = await chromium.launch({ channel:'msedge', headless:true });
    const page = await browser.newPage();
    page.setDefaultTimeout(12000);
    const alerts = [], errors = [];
    page.on('dialog', dialog => { alerts.push(dialog.message()); void dialog.accept(); });
    page.on('pageerror', error => errors.push(error.message));
    const url = 'http://127.0.0.1:' + server.address().port + '/ヴァンガード/VGカードリスト/';
    await page.goto(url + 'register.html');
    await page.waitForURL(url => decodeURIComponent(url.pathname).endsWith('/登録・開発/register.html'));
    const persona = page.getByRole('button', { name:'ペルソナライドアイコンあり' });
    const pressed = () => persona.getAttribute('aria-pressed');
    await page.locator('#cardId').fill('DZ-TEST/009');
    assert.equal(await pressed(), 'false');
    assert(await page.locator('#dStandard').isChecked());
    await page.locator('#grade').selectOption('3');
    assert.equal(await pressed(), 'false');
    await page.locator('#cardType').selectOption('ノーマルユニット');
    assert.equal(await pressed(), 'true');
    await page.locator('#grade').selectOption('1');
    assert.equal(await pressed(), 'false');
    assert.equal(await persona.isDisabled(), true);
    await page.evaluate(card => registrationCopyOptions.apply({...card, grade:'1', personaRideIcon:true}), noClan);
    assert.equal(await pressed(), 'false');
    assert.equal(await persona.isDisabled(), true);
    await page.locator('#grade').selectOption('4');
    assert.equal(await pressed(), 'false');
    await page.locator('#grade').selectOption('10');
    assert.equal(await pressed(), 'true');
    await page.locator('#cardId').fill('V-TEST/009');
    assert.equal(await pressed(), 'false');
    await page.locator('#cardId').fill('D-TEST/009');
    assert.equal(await pressed(), 'true');
    await page.locator('#cardType').selectOption('トリガーユニット');
    assert.equal(await pressed(), 'false');
    await page.locator('#cardType').selectOption('ノーマルユニット');
    await persona.click();
    await page.locator('#grade').selectOption('3');
    assert.equal(await pressed(), 'false');
    await page.evaluate(card => registrationCopyOptions.apply(card), existing);
    assert.equal(await pressed(), 'false');
    assert(await page.locator('#imaginaryGift').isVisible());
    await page.locator('#imaginaryGift').selectOption('');
    await page.evaluate(() => { document.querySelector('#name').value = '追加カード'; });
    await page.locator('#image').setInputFiles({
      name:'card.png', mimeType:'image/png', buffer:Buffer.from(image.split(',')[1],'base64')
    });
    await page.locator('#cardId').dispatchEvent('change');
    await page.locator('.card-number-warning img').waitFor();
    assert.equal(await page.locator('#cardId').inputValue(), existing.cardId);
    await page.locator('#rarity').selectOption('RR');
    const rarityLock = page.locator('.rarity-lock');
    await rarityLock.click();
    await page.locator('#registerButton').click();
    const confirm = page.getByRole('dialog', { name:'このカード番号は登録済みです' });
    await confirm.waitFor({timeout: 4000}).catch(error => {
      throw Error([...alerts, ...errors].join('\n') || error.message, { cause:error });
    });
    assert.equal(await confirm.locator('img').getAttribute('alt'), existing.name);
    await confirm.getByRole('button', { name:'キャンセル' }).click();
    assert.equal((await page.evaluate(() => registrationCopyOptions.local())).length, 0);
    await page.locator('#registerButton').click();
    await confirm.getByRole('button', { name:'同じ番号で別カードとして登録' }).click();
    await page.waitForFunction(async () => (await registrationCopyOptions.local()).length === 1);
    const [added] = await page.evaluate(() => registrationCopyOptions.local());
    assert.notEqual(added.cardId, existing.cardId);
    assert.equal(added.cardNumber, existing.cardId);
    assert.equal(added.rarity, 'RR');
    assert.equal(await page.locator('#rarity').inputValue(), 'RR');
    assert.equal(await page.locator('#rarity').isDisabled(), true);
    await rarityLock.click();
    assert.equal(await page.locator('#rarity').isEnabled(), true);
    assert.equal(added.imaginaryGift, '');
    assert.equal(added.personaRideIcon, false);
    assert.deepEqual(added.regulations, ['V','P']);
    await page.locator('#overwriteCardId').fill(existing.cardId);
    await page.locator('#loadOverwriteButton').click();
    const variants = page.getByRole('dialog', { name:'上書きするカードを選択' });
    await variants.getByRole('button', { name:/追加カード/ }).click();
    await page.locator('#overwriteButton:enabled').waitFor();
    assert.equal(await page.locator('#name').inputValue(), '追加カード');
    await page.locator('#imaginaryGift').selectOption('アクセル');
    await page.locator('#overwriteButton').click();
    await page.waitForFunction(async () => (await registrationCopyOptions.local())[0]?.imaginaryGift === 'アクセル');
    const download = page.waitForEvent('download');
    await page.locator('#exportJsonButton').click();
    const exported = JSON.parse(await fs.readFile(await (await download).path(), 'utf8'));
    assert.equal(exported.length, 3);
    assert.equal(exported.find(c => c.cardId === existing.cardId).imaginaryGift, 'フォース');
    assert.equal(exported.find(c => c.cardId === added.cardId).imaginaryGift, 'アクセル');
    assert(alerts.some(message => /カードを登録しました/.test(message)));

    await page.goto(url + 'VG-list.html');
    await page.waitForFunction(id => typeof cards !== 'undefined' && cards.some(card => card.cardId === id), added.cardId);
    await page.evaluate(id => openCardModal(cards.find(c => c.cardId === id)), noClan.cardId);
    assert.equal(await page.locator('#modalClan').isVisible(), false);
    assert.equal(await page.locator('#modalShield').textContent(),'0');
    assert.match(await page.locator('#modalCardMetadata').textContent(), /ペルソナライドアイコン：あり/);
    await page.evaluate(id => openCardModal(cards.find(c => c.cardId === id)), existing.cardId);
    assert(await page.locator('#modalClan').isVisible());
    assert.match(await page.locator('#modalCardMetadata').textContent(), /イマジナリーギフト：フォース.*Vスタンダード \/ Pスタンダード/);
    await page.locator('#closeModalButton').click();
    await page.locator('#regulationButtons [data-value="V"]').click();
    assert.equal(await page.locator('#triggerTypeButtons [data-value="オーバー"]').isVisible(), false);
    assert.equal(await page.locator('#triggerTypeButtons [data-value="スタンド"]').isVisible(), false);
    await page.locator('#regulationButtons [data-value="D"]').click();
    assert(await page.locator('#triggerTypeButtons [data-value="オーバー"]').isVisible());
    assert.deepEqual(errors, []);
    console.log('PASS: metadata registration, duplicate image warning, distinct variants and overwrite, JSON export, detail rows and V/D trigger filters');
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
