const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const { once } = require('node:events');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE
  || 'C:/Users/masag/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

const root = path.resolve(__dirname,'../..');
const mimeTypes = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="60" height="90"><rect width="60" height="90" fill="orange"/></svg>');
const cards = [0, 1, 3].map(grade => ({
  cardId: 'grade' + grade, name: 'テスト' + grade, grade, cardType: 'ノーマルユニット', image, power: 7000, shield: 5000, effect: '',
  clan: 'ロイヤルパラディン', vStandard: true
}));
function recipe(key, regulation) {
  const d = key === 'd';
  return {
    recipeId: key, title: '再現デッキ ' + key, character: 'テスト対戦相手 ' + key, regulation,
    rideDeck: d ? [{ cardNumber: 'grade0' }, { cardNumber: 'grade1' }] : [],
    mainDeck: [...(d ? [] : [{ cardNumber: 'grade0' }]), { cardNumber: 'grade1', quantity: 24 }, { cardNumber: 'grade3', quantity: 25 }]
  };
}

(async () => {
  const server = http.createServer(async (req, res) => {
    try {
      const file = path.resolve(root, '.' + decodeURIComponent(req.url.split('?')[0]));
      if (!file.startsWith(root + path.sep)) throw Error('invalid path');
      const body = await fs.readFile(file);
      res.writeHead(200, { 'Content-Type': mimeTypes[path.extname(file)] || 'application/octet-stream' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      const original = URL.createObjectURL;
      URL.createObjectURL = blob => {
        if (blob.type === 'image/svg+xml') window.testPlaymat = blob.text();
        return original.call(URL, blob);
      };
    });
    await page.route('**/cards_data.json', route => route.fulfill({ json: cards }));
    const d = recipe('d'); // 旧データはレギュレーションの記録がなくてもD版で選べる
    await page.route('**/VG-registered-recipes.json', route => route.fulfill({ json: { recipes: [d] } }));
    await page.route('**/learn-decks.json', route => route.fulfill({ json: {
      decks: [], characters: [{
        id: 'legacy', name: '旧形式のキャラ',
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
        dialogue: { 対戦前: ['移行するセリフ'] }
      }]
    } }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const rule = 'http://127.0.0.1:' + server.address().port + '/' + encodeURI('VG/VG-rule.html');
    await page.goto(rule);
    assert.equal(await page.locator('.game-formats a').count(), 3);
    await page.locator('.game-formats').getByRole('link', { name: 'Vスタンダード' }).click();
    await page.waitForFunction(() => document.querySelector('#learn-status').textContent.includes('練習用デッキがありません'));
    assert.equal(await page.locator('#learn-start').isDisabled(), true);
    await page.locator('#learn-setup').getByRole('link', { name: 'ルール紹介に戻る' }).click();
    assert.equal(new URL(page.url()).hash, '#game-title');

    const admin = new URL('登録・開発/index.html', rule).href;
    await page.goto(admin);
    await page.getByRole('link', { name: /ゲームで覚える用デッキ登録/ }).click();
    const hub = page.url();
    await page.locator('#learn-character-fields:enabled').waitFor();
    const vPanel = page.locator('[data-regulation="Vスタンダード"]');
    const pPanel = page.locator('[data-regulation="Pスタンダード"]');
    await page.locator('#learn-character-edit').selectOption('legacy');
    for (const panel of [vPanel, pPanel]) {
      assert.equal(await panel.getByLabel('対戦前', { exact: true }).inputValue(), '移行するセリフ');
    }
    await page.locator('#learn-character-edit').selectOption('');
    await page.getByLabel('キャラ名', { exact: true }).fill('練習相手');
    await pPanel.locator(':scope > summary').click();
    const expectedPortraits = {};
    for (const [id, panel, color] of [['v', vPanel, 'orange'], ['p', pPanel, 'blue']]) {
      await panel.getByLabel('キャラ画像', { exact: true }).setInputFiles({
        name: id + '.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(decodeURIComponent(image.split(',')[1]).replace('orange', color))
      });
      await panel.getByLabel('対戦前', { exact: true }).fill(id + 'の対戦前の一言\n二行目のセリフ');
      await panel.getByText('ファイト中のルール説明を設定', { exact: true }).click();
      await panel.getByLabel('先攻決定', { exact: true }).fill(id + 'は私から始めるね。');
      await page.getByRole('button', { name: 'キャラを保存' }).click();
      await page.waitForFunction(() => !document.querySelector('#learn-character-fields').disabled);
      assert.match(await page.locator('#learn-character-status').textContent(), /キャラを保存しました/);
      expectedPortraits[id] = await panel.locator('.learn-character-preview').getAttribute('src');
      assert.match(expectedPortraits[id], /^data:image\//);
    }
    assert.notEqual(expectedPortraits.v, expectedPortraits.p);
    for (const [label, suffix] of [['Vスタンダード', 'v'], ['Pスタンダード', 'p']]) {
      await page.locator('#regulation').selectOption({label});
      await page.locator('#clan').selectOption('ロイヤルパラディン');
      await page.getByRole('button', { name: 'デッキを作る' }).click();
      await page.locator('#saveDeck:enabled').waitFor({ timeout: 5000 }).catch(async error => {
        throw Error([page.url(), await page.locator('#deckStatus').allTextContents(), ...errors].join('\n'), { cause: error });
      });
      assert.equal(await page.locator('#zoneButtons [data-zone="ride"]').isVisible(), false);
      await page.locator('#deckName').fill('練習用 ' + suffix);
      await page.getByLabel('相手として登場するキャラ').selectOption({ label: '練習相手' });
      for (const [grade, quantity] of [[0, 1], [1, 4], [3, 4]]) {
        for (let i = 0; i < quantity; i++) {
          await page.getByRole('button', { name: 'テスト' + grade + 'を1枚追加', exact: true }).click();
        }
      }
      await page.locator('#saveDeck').click();
      await page.waitForURL(hub);
      await page.locator('#learn-deck-list').getByText('練習用 ' + suffix).waitFor();
    }
    await page.locator('#learn-deck-list').getByRole('link', {name: /練習用 v/}).click();
    await page.locator('#saveDeck:enabled').waitFor();
    assert.equal(await page.locator('#deckName').inputValue(), '練習用 v');
    assert.equal(await page.getByLabel('相手として登場するキャラ').locator('option:checked').textContent(), '練習相手');
    assert.match(await page.locator('#headerDeckCount').textContent(), /9\/50枚/);
    await page.goto(rule);
    for (const [label, id] of [['Dスタンダード', 'd'], ['Vスタンダード', 'v'], ['Pスタンダード', 'p']]) {
      await page.locator('.game-formats').getByRole('link', { name: label }).click();
      await page.locator('#learn-start:enabled').waitFor();
      assert.match(await page.locator('#learn-setup h1').textContent(), new RegExp(label));
      const options = await page.locator('#learn-player option').evaluateAll(items => items.map(o => o.textContent));
      assert.equal(options.length, 1);
      assert.match(options[0], new RegExp((id === 'd' ? '再現デッキ ' : '練習用 ') + id + '$'));
      assert.equal(await page.locator('#learn-enemy').inputValue(), await page.locator('#learn-player').inputValue());
      assert.equal(await page.locator('#learn-character-field').isVisible(), id === 'd');
      await page.locator('#learn-mode').selectOption('off');
      await page.locator('#learn-start').click();
      if (id === 'd') {
        await page.locator('.story-skip').click();
      } else {
        assert.equal(options[0], '練習用 ' + id);
        assert.match(await page.locator('#learn-enemy option:checked').textContent(), /^練習相手 ／ /);
        await page.locator('#story[open]').waitFor();
        assert.equal(await page.locator('.story-speaker').textContent(), '練習相手');
        assert.equal(await page.locator('#story p').textContent(), id + 'の対戦前の一言');
        assert.equal(await page.locator('.story-cast img').getAttribute('alt'), '練習相手');
        assert.equal(await page.locator('.story-cast img').getAttribute('src'), expectedPortraits[id]);
        await page.locator('.story-next').click();
        assert.equal(await page.locator('#story p').textContent(), '二行目のセリフ');
        await page.locator('.story-next').click();
      }
      await page.getByRole('button', { name: '手札を確定', exact: true }).waitFor();
      assert.equal(await page.locator('#hand > button').count(), 5);
      if (id === 'd') {
        assert.equal(await page.locator('.hidden-pile img[alt$="ライドデッキ"]').count(), 2);
      } else {
        assert.doesNotMatch(await page.evaluate(() => window.testPlaymat), /ライドデッキ|RIDE DECK/);
        assert.equal(await page.locator('.hidden-pile img[alt$="ライドデッキ"]').count(), 0);
        assert.equal(await page.locator('.opponent.hud b').textContent(), '練習相手');
        assert.equal(await page.locator('.player.hud img[alt="練習相手"]').count(), 0);
        await page.getByRole('button', { name: '手札を確定', exact: true }).click();
        await page.locator('#learn-coach[open]').waitFor();
        assert.equal(await page.locator('#learn-coach p').textContent(), id + 'は私から始めるね。');
      }
      await page.goto(rule);
    }
    assert.deepEqual(errors, []);
    await page.goto(hub);
    const downloadEvent = page.waitForEvent('download');
    await page.getByRole('button', {name:'全デッキとキャラをJSONに書き出す'}).click();
    const archive = JSON.parse(await fs.readFile(await (await downloadEvent).path(), 'utf8'));
    assert.equal(archive.characters.length, 2);
    const registered = archive.characters.find(character => character.name === '練習相手');
    assert.equal(archive.decks.length, 2);
    assert(archive.decks.every(deck => deck.characterId === registered.id));
    assert.equal(registered.profiles['Vスタンダード'].image, expectedPortraits.v);
    assert.equal(registered.profiles['Pスタンダード'].image, expectedPortraits.p);
    console.log('PASS: legacy profile migration, independent V/P portraits and dialogue, export, deck assignments and playmat zones');
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
