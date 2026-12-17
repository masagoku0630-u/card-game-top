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
const ownStarter = {...cards[0], cardId: 'DZ-SS22/051', name: '熱気の刃 アルダート',
  effect: '【自】:このユニットがライドされた時、あなたが後攻なら、1枚引く。'};
const enemyStarter = {...ownStarter, cardId: 'enemy-starter', name: '相手のデッキのファーストヴァンガード'};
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
    browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL || 'msedge', headless: true });
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    await page.addInitScript(() => {
      const original = URL.createObjectURL;
      URL.createObjectURL = blob => {
        if (blob.type === 'image/svg+xml') window.testPlaymat = blob.text();
        return original.call(URL, blob);
      };
    });
    await page.route('**/cards_data.json', route => route.fulfill({ json: [...cards, ownStarter, enemyStarter] }));
    const d = {...recipe('d'), character: '明導アキナ'}; // 旧データはレギュレーションの記録がなくてもD版で選べる
    const rivals = ['員弁ナオ', '清蔵タイゾウ', '西塔ミコト', '伊勢木マサノリ'].map((character, index) => ({
      ...d, character, recipeId: 'rival-' + index, title: character + 'のデッキ'
    }));
    rivals[0].rideDeck = [{cardNumber: ownStarter.cardId}, ...d.rideDeck.slice(1)];
    const alternate = {
      ...rivals.at(-1), recipeId: 'alternate', title: '伊勢木マサノリの別デッキ',
      rideDeck: [{cardNumber: enemyStarter.cardId}, ...d.rideDeck.slice(1)]
    };
    const dRecipes = [d, ...rivals, alternate];
    await page.route('**/VG-registered-recipes.json', route => route.fulfill({ json: { recipes: dRecipes } }));
    const published = {
      decks: [], characters: [{
        id: 'legacy', name: '旧形式のキャラ',
        image: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lXcAAAAASUVORK5CYII=',
        dialogue: { 対戦前: ['移行するセリフ'] }
      }]
    };
    await page.route('**/learn-decks.json', route => route.fulfill({ json: published }));
    await page.route('**/__publish-json', route => route.fulfill({ status: 204, headers: {'X-TCG-JSON-Publish': '1'} }));
    await page.route('**/__publish-json/**/learn-decks.json', route => route.request().method() === 'PUT'
      ? route.fulfill({ status: 204 })
      : route.fulfill({ json: published, headers: {'ETag': '"test-revision"'} }));
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const rule = 'http://127.0.0.1:' + server.address().port + '/' + encodeURI('VG/VG-rule.html');
    const admin = new URL('登録・開発/index.html', rule).href;
    async function openFight(label, preview = false, skipIntro = false) {
      await page.goto(preview ? admin : rule);
      const link = preview
        ? page.getByRole('link', {name: new RegExp('ゲームで覚える（' + label + '）')})
        : page.locator('.game-formats').getByRole('link', {name: label, exact: true});
      await link.click();
      await page.locator('.fight-landscape-start').click();
      const intro = page.locator('#story[open]');
      await intro.waitFor();
      assert.equal(await page.locator('#learn-setup').isVisible(), false);
      assert.equal(await intro.locator('.story-speaker').textContent(), '明導アキナ');
      if (skipIntro) {
        await intro.getByRole('button', {name:'スキップ', exact:true}).click();
      } else {
        await intro.getByRole('button', {name:/^次へ/}).click();
        assert.match(await intro.locator('p').textContent(), /まずは自分が使うデッキ/);
        await intro.getByRole('button', {name:'自分のデッキを選ぶ', exact:true}).click();
      }
      await page.locator('#learn-setup[open]').waitFor();
    }
    await page.goto(rule);
    assert.equal(await page.locator('.game-formats a').count(), 1);
    assert.equal(await page.locator('.game-formats button:disabled').count(), 2);
    await openFight('Vスタンダード', true, true);
    await page.waitForFunction(() => document.querySelector('#learn-status').textContent.includes('練習用デッキがありません'));
    assert.equal(await page.locator('#learn-start').isDisabled(), true);
    assert.equal(await page.locator('#learn-next').isDisabled(), true);
    assert.equal(await page.locator('#learn-character-field').isVisible(), false);
    await page.locator('#learn-setup').getByRole('link', { name: '登録・開発トップに戻る' }).click();
    assert.equal(page.url(), admin);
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
    for (const [label, id] of [['Dスタンダード', 'd'], ['Vスタンダード', 'v'], ['Pスタンダード', 'p']]) {
      await openFight(label, id !== 'd');
      const next = page.getByRole('button', {name:'相手のデッキ選択へ', exact:true});
      await next.waitFor();
      await page.locator('#learn-next:enabled').waitFor();
      assert.match(await page.locator('#learn-setup h1').textContent(), new RegExp(label));
      const playerDecks = page.locator('#learn-player');
      const enemyDecks = page.locator('#learn-enemy');
      const playerChoice = playerDecks.locator('input:checked');
      const enemyChoice = enemyDecks.locator('input:checked');
      const choices = await playerDecks.locator('.learn-deck-choice').allTextContents();
      assert.equal(choices.length, id === 'd' ? dRecipes.length : 1);
      assert.match(choices[0], new RegExp((id === 'd' ? '再現デッキ ' : '練習用 ') + id + '$'));
      assert.equal(await playerDecks.isVisible(), true);
      assert.equal(await enemyDecks.isVisible(), false);
      assert.equal(await page.locator('#learn-start').isVisible(), false);
      const defaultDeck = await playerChoice.inputValue();
      if (id === 'd') {
        await playerChoice.press('ArrowDown');
        assert.equal(await playerChoice.inputValue(), 'rival-0');
      }
      await next.click();
      assert.equal(await playerDecks.isVisible(), false);
      assert.equal(await enemyDecks.isVisible(), true);
      assert.equal(await enemyChoice.inputValue(), defaultDeck);
      assert.equal(await page.locator('#learn-order-limit').count(), 0);
      assert.equal(await page.locator('#learn-character-field').isVisible(), true);
      const rail = page.locator('#learn-character-rail');
      if (id === 'd') {
        assert.equal(await rail.getByRole('radio').count(), 5);
        await page.waitForFunction(() => document.querySelector('#learn-character-rail img').naturalWidth > 0);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.equal(await page.getByRole('button', {name: '前のキャラを表示'}).isDisabled(), true);
        await page.getByRole('button', {name: '次のキャラを表示'}).click();
        await page.waitForFunction(() => document.querySelector('#learn-character-rail').scrollLeft > 0);
        assert.equal(await rail.getByRole('radio', {name: d.character}).isChecked(), true);
        const last = rail.getByText(alternate.character, {exact: true});
        await last.click();
        const radio = rail.getByRole('radio', {name: alternate.character});
        assert.equal(await radio.isChecked(), true);
        assert.deepEqual(await enemyDecks.locator('.learn-deck-choice').allTextContents(), [rivals.at(-1).title, alternate.title]);
        await radio.press('ArrowLeft');
        assert.equal(await rail.getByRole('radio', {name: '西塔ミコト'}).isChecked(), true);
        assert.equal(await enemyChoice.inputValue(), 'rival-2');
        await rail.getByRole('radio', {name: '西塔ミコト'}).press('ArrowRight');
        await enemyDecks.getByText(alternate.title, {exact: true}).click();
        assert.equal(await enemyChoice.inputValue(), alternate.recipeId);
        await page.getByRole('button', {name:'自分のデッキ選択に戻る', exact:true}).click();
        assert.equal(await playerDecks.isVisible(), true);
        assert.equal(await enemyDecks.isVisible(), false);
        assert.equal(await playerChoice.inputValue(), 'rival-0');
        await next.click();
        assert.equal(await enemyChoice.inputValue(), alternate.recipeId);
      } else {
        assert.equal(await rail.getByRole('radio', {name: '練習相手'}).isChecked(), true);
        assert.equal(await rail.locator('img').getAttribute('src'), expectedPortraits[id]);
      }
      await page.locator('#learn-mode').selectOption(id === 'd' ? 'on' : 'off');
      await page.locator('#learn-start').click();
      if (id === 'd') {
        await page.locator('#story[open]').waitFor();
        assert.equal(await page.locator('.story-speaker').textContent(), alternate.character);
        await page.locator('.story-skip').click();
      } else {
        assert.equal(choices[0], '練習用 ' + id);
        assert.match(await enemyDecks.locator('label:has(input:checked)').textContent(), /^練習相手 ／ /);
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
        await page.getByRole('button', { name: '手札を確定', exact: true }).click();
        await page.locator('[data-unit-side="player"][data-unit-slot="vanguard"]').getByAltText(ownStarter.name).waitFor();
        await page.locator('[data-unit-side="opponent"][data-unit-slot="vanguard"]').getByAltText(enemyStarter.name).waitFor();
        const detail = page.locator('#detail[open]');
        const rideTitle = detail.getByText('ライドデッキからライドするカードを選択', {exact: true});
        const coachNext = page.locator('#learn-coach[open] button');
        while (!(await rideTitle.isVisible())) {
          await rideTitle.or(coachNext).first().waitFor();
          if (await coachNext.isVisible()) await coachNext.click();
        }
        assert.equal(await detail.evaluate(el=>getComputedStyle(el,'::backdrop').backgroundColor),'rgb(0, 0, 0)');
        await detail.getByRole('button', {name: cards[1].name, exact: true}).click();
        await detail.getByText('捨てる手札を1枚選んでライド', {exact: true}).waitFor();
        const handBefore = await page.locator('#hand > button').count();
        await detail.locator('.card-option').first().click();
        await page.waitForFunction(expected => document.querySelector('.phase h1').textContent === 'メインフェイズ' &&
          document.querySelector('#hand').children.length === expected, handBefore,
          {timeout: 8000}).catch(async error => {
          throw Error(`ライド後の手札枚数: ${await page.locator('#hand > button').count()}（ライド前: ${handBefore}）\n${errors.join('\n')}`, {cause: error});
        });
        assert.equal(await detail.count(),0);
        assert.equal(await page.locator('#ability-demo-controls').isVisible(),false);
        assert.equal(await page.locator('#ability-demo-run').isVisible(),false);
      } else {
        assert.doesNotMatch(await page.evaluate(() => window.testPlaymat), /ライドデッキ|RIDE DECK/);
        assert.equal(await page.locator('.hidden-pile img[alt$="ライドデッキ"]').count(), 0);
        assert.equal(await page.locator('.opponent.hud b').textContent(), '練習相手');
        assert.equal(await page.locator('.player.hud img[alt="練習相手"]').count(), 0);
        await page.getByRole('button', { name: '手札を確定', exact: true }).click();
        await page.locator('#learn-coach[open]').waitFor();
        assert.equal(await page.locator('#learn-coach p').textContent(), id + 'は私から始めるね。');
      }
    }
    assert.deepEqual(errors, []);
    await page.goto(hub);
    const [saved] = await Promise.all([
      page.waitForResponse(response => response.request().method() === 'PUT' && response.url().endsWith('/learn-decks.json')),
      page.getByRole('button', {name:'公開JSONに上書き保存'}).click()
    ]);
    assert.equal(saved.status(), 204);
    const archive = saved.request().postDataJSON();
    assert.equal(archive.characters.length, 2);
    const registered = archive.characters.find(character => character.name === '練習相手');
    assert.equal(archive.decks.length, 2);
    assert(archive.decks.every(deck => deck.characterId === registered.id));
    assert.equal(registered.profiles['Vスタンダード'].image, expectedPortraits.v);
    assert.equal(registered.profiles['Pスタンダード'].image, expectedPortraits.p);
    console.log('PASS: introductory dialogue, own deck then opponent deck, back navigation, chosen decks in the fight, and V/P profiles');
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
