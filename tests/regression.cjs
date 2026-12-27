// Regression tests for the 1.7.0 fixes. Each case runs independently so one failure does not hide others.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { JSDOM } = require('jsdom');
const source = fs.readFileSync(process.env.DPT_SOURCE || path.resolve(__dirname, '../Discord-PowerTools.user.js'), 'utf8');

const GUILD = '111111111111111111';
const CHANNEL = '222222222222222222';
const MSG = '333333333333333333';
const OTHER = '444444444444444444';
const NAV = 'DiscordPowerTools:serverChannelDataV1';
const wait = ms => new Promise(r => setTimeout(r, ms));
const plain = value => JSON.parse(JSON.stringify(value));

function setup({ values = {}, title = `Discord | #general | Dragon Den`, url = `https://discord.com/channels/${GUILD}/${CHANNEL}`, body = '' } = {}) {
  const dom = new JSDOM(`<!doctype html><html><head><title>${title}</title></head><body><main>${body}</main></body></html>`, {
    url, runScripts: 'outside-only', pretendToBeVisual: true
  });
  const w = dom.window;
  const saved = new Map(Object.entries(values));
  w.GM_getValue = (key, fallback) => saved.has(key) ? structuredClone(saved.get(key)) : fallback;
  w.GM_setValue = (key, value) => saved.set(key, plain(value));
  w.HTMLElement.prototype.scrollIntoView = function() {};
  w.HTMLElement.prototype.scrollTo = function() {};
  w.console.warn = () => {};
  // `run` evaluates an expression inside the userscript closure.
  w.eval(source.replace('  function boot() {', '  window.__run = code => eval(code);\n  function boot() {'));
  w.__run('boot()');
  return { w, saved, run: w.__run, $: s => w.document.querySelector(s), close: () => w.close() };
}
const buttonByText = (root, text) => [...root.querySelectorAll('button')].find(b => b.textContent === text);
const key = (w, target, init) => {
  const event = new w.KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
};

const cases = {
  'picking a reply reads the reply, not the quoted message'() {
    const t = setup({ body: `<ol><li id="chat-messages-${CHANNEL}-${MSG}"><div data-list-item-id="chat-messages___chat-messages-${CHANNEL}-${MSG}">
      <div id="message-reply-context-${MSG}"><span>Quoted</span><div id="message-content-${OTHER}">quoted text</div></div>
      <h3><span id="message-username-${MSG}">Replier</span></h3><div id="message-content-${MSG}">actual reply</div></div></li></ol>` });
    t.w.__c = t.$('[data-list-item-id]');
    const r = plain(t.run('extractMessageRecord(window.__c)'));
    assert.equal(r.messageId, MSG); assert.equal(r.text, 'actual reply'); assert.equal(r.author, 'Replier');
    t.close();
  },
  'a message containing a message link keeps its own identity'() {
    const t = setup({ body: `<ol><li id="chat-messages-${CHANNEL}-${MSG}"><div id="message-content-${MSG}">see <a href="https://discord.com/channels/9/8/${OTHER}">this</a></div></li></ol>` });
    t.w.__c = t.$('li');
    const r = plain(t.run('extractMessageRecord(window.__c)'));
    assert.equal(r.path, `/channels/${GUILD}/${CHANNEL}/${MSG}`);
    t.close();
  },
  'grouped messages resolve their author'() {
    const t = setup({ body: `<ol><li id="chat-messages-${CHANNEL}-${OTHER}"><span id="message-username-${OTHER}">Ember</span><div id="message-content-${OTHER}">one</div></li>
      <li id="chat-messages-${CHANNEL}-${MSG}"><div aria-labelledby="message-username-${OTHER} message-content-${MSG}"><div id="message-content-${MSG}">two</div></div></li></ol>` });
    t.w.__c = t.$(`#chat-messages-${CHANNEL}-${MSG}`);
    assert.equal(t.run('extractMessageAuthor(window.__c)'), 'Ember');
    t.close();
  },
  'avatars are not media and one attachment is listed once'() {
    const file = `/attachments/1/2/cat.png`;
    const t = setup({ body: `<ol><li id="chat-messages-${CHANNEL}-${MSG}"><img width="80" height="80" src="https://cdn.discordapp.com/avatars/1/a.webp?size=80">
      <div id="message-content-${MSG}">cat</div><a href="https://cdn.discordapp.com${file}?ex=1"></a><img width="400" height="300" src="https://media.discordapp.net${file}?ex=1&width=400"></li></ol>` });
    t.w.__c = t.$('li');
    t.run('setSelectedMessage(window.__c)');
    let items = plain(t.run('extractSelectedMediaItems()'));
    assert.equal(items.length, 1); assert.equal(items[0].type, 'image');
    assert.match(items[0].url, /^https:\/\/cdn\.discordapp\.com/);
    t.w.__c.remove();
    items = plain(t.run('extractSelectedMediaItems()'));
    assert.equal(items.length, 1, 'attachments survive the message being unmounted');
    t.close();
  },
  'bookmarking keeps the source message of the inspected media'() {
    const t = setup();
    t.run(`selectedMessage = { link: 'https://discord.com/wrong', author: 'Wrong' }; toggleMediaBookmark({ url: 'https://x.test/a.png', messageLink: 'https://discord.com/right', author: 'Right' })`);
    assert.equal(t.run(`mediaData.saved['https://x.test/a.png'].author`), 'Right');
    t.close();
  },
  'reload before Discord renders does not overwrite saved names'() {
    const k = `${GUILD}:${CHANNEL}`;
    const rec = { key: k, guildId: GUILD, channelId: CHANNEL, path: `/channels/${GUILD}/${CHANNEL}`, channelName: 'general', serverName: 'Dragon Den' };
    const t = setup({ title: 'Discord', values: { [NAV]: { recent: [rec], serverFavorites: { [GUILD]: { guildId: GUILD, serverName: 'Dragon Den', path: rec.path } } } } });
    const nav = t.saved.get(NAV);
    assert.equal(nav.recent[0].channelName, 'general'); assert.equal(nav.serverFavorites[GUILD].serverName, 'Dragon Den');
    t.close();
  },
  'channel names are cleaned of status text'() {
    const t = setup({ title: '• Discord | #x | Dragon Den', body: `<a href="/channels/${GUILD}/${CHANNEL}" aria-label="unread, general (text channel)">general</a>` });
    assert.equal(t.run('makeCurrentRecord().channelName'), 'general');
    t.close();
  },
  'notes save to the channel they were written for'() {
    const t = setup();
    t.run(`setDashboardTab('servers')`);
    const note = t.$('.dpt-nav-note'); note.value = 'for general';
    note.dispatchEvent(new t.w.Event('input', { bubbles: true }));
    t.w.history.pushState({}, '', `/channels/${GUILD}/${OTHER}`);
    buttonByText(t.$('#dpt-panel'), 'Save Note').click();
    assert.deepEqual(plain(t.run('navData.notes')), { [`${GUILD}:${CHANNEL}`]: 'for general' });
    t.close();
  },
  'unsaved note drafts survive a re-render'() {
    const t = setup();
    t.run(`setDashboardTab('servers')`);
    const note = t.$('.dpt-nav-note'); note.value = 'draft';
    note.dispatchEvent(new t.w.Event('input', { bubbles: true }));
    t.run('renderServerChannelStudio()');
    assert.equal(t.$('.dpt-nav-note').value, 'draft');
    t.close();
  },
  'server auto-apply cannot override the master switch'() {
    const t = setup({ values: {
      'DiscordPowerTools:settingsV3': { enabled: false },
      [NAV]: { serverWorkspaces: { [GUILD]: { autoApply: true, snapshot: { settings: { enabled: true } } } } }
    } });
    assert.equal(t.run('settings.enabled'), false);
    t.close();
  },
  'header buttons do not start a drag'() {
    const t = setup();
    t.run('panel.hidden = false');
    const event = new t.w.MouseEvent('pointerdown', { bubbles: true, cancelable: true, button: 0 });
    t.$('.dpt-close').dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
    t.close();
  },
  'a hidden panel keeps its default position'() {
    const t = setup();
    t.w.dispatchEvent(new t.w.Event('resize'));
    assert.equal(t.$('#dpt-panel').style.left, '');
    t.close();
  },
  'badges announce that the dashboard opened'() {
    const t = setup();
    t.$('#dpt-privacy-badge').click();
    assert.equal(t.$('#dpt-launcher').getAttribute('aria-expanded'), 'true');
    t.close();
  },
  'shortcuts work from the message box'() {
    const t = setup({ body: '<textarea id="box"></textarea>' });
    key(t.w, t.$('#box'), { altKey: true, shiftKey: true, key: 'Ï', code: 'KeyF' });
    assert.equal(t.run('focusData.focusMode'), true);
    key(t.w, t.$('#box'), { altKey: true, shiftKey: true, key: 'P', code: 'KeyP' });
    assert.equal(t.$('#dpt-panel').hidden, false);
    key(t.w, t.$('#box'), { altKey: true, shiftKey: true, ctrlKey: true, key: 'F', code: 'KeyF' });
    assert.equal(t.run('focusData.focusMode'), true, 'Ctrl combination ignored');
    t.close();
  },
  'cancelling the picker does not leak Escape to Discord'() {
    const t = setup();
    let leaked = false;
    t.w.document.body.addEventListener('keydown', () => { leaked = true; });
    t.run('startMessagePickMode()');
    key(t.w, t.w.document.body, { key: 'Escape' });
    assert.equal(leaked, false); assert.equal(t.run('messagePickMode'), false);
    t.close();
  },
  'link cleaning keeps functional parameters and punctuation'() {
    const t = setup();
    t.w.__clean = s => { t.w.__s = s; return t.run('sanitizeTextLinks(window.__s, false, true)'); };
    assert.equal(t.w.__clean('https://github.com/a/b?ref=dev'), 'https://github.com/a/b?ref=dev');
    assert.equal(t.w.__clean('https://ship.test/?tracking=1Z9'), 'https://ship.test/?tracking=1Z9');
    assert.equal(t.w.__clean('Go to https://a.test.'), 'Go to https://a.test.');
    assert.equal(t.w.__clean('See https://a.test/x?utm_source=b, ok'), 'See https://a.test/x, ok');
    assert.equal(t.w.__clean('https://youtu.be/abc?si=zzz&t=5'), 'https://youtu.be/abc?t=5');
    assert.equal(t.w.__clean('https://a.test/?si=metric'), 'https://a.test/?si=metric');
    t.close();
  },
  'bulk deletes need a second click'() {
    const t = setup();
    let count = 0; t.w.__hit = () => count++;
    t.w.__b = t.run(`confirmButton('Clear All', window.__hit)`);
    t.w.__b.click(); assert.equal(count, 0); assert.equal(t.w.__b.textContent, 'Confirm?');
    t.w.__b.click(); assert.equal(count, 0, 'accidental double click ignored');
    return wait(450).then(() => { t.w.__b.click(); assert.equal(count, 1); t.close(); });
  },
  'records saved in another tab are picked up, not overwritten'() {
    const t = setup();
    const other = t.saved.get(NAV);
    other.notes['1:2'] = 'from other tab';
    t.saved.set(NAV, other);
    t.w.dispatchEvent(new t.w.Event('focus'));
    t.run(`setCurrentChannelNote('mine')`);
    assert.equal(t.saved.get(NAV).notes['1:2'], 'from other tab');
    t.close();
  },
  'smart search supports arrow keys'() {
    const t = setup();
    t.run(`openPanel('search')`);
    const input = t.$('[data-smart-search-input]');
    key(t.w, input, { key: 'ArrowDown' });
    assert.equal(t.$('.dpt-smart-result.selected').getAttribute('data-smart-result-index'), '1');
    t.close();
  },
  'a snapshot round-trips through import without replacing existing records'() {
    const a = setup();
    a.run(`messageData.saved['m1'] = { key: 'm1', path: '/channels/1/2/3', text: 'hello', author: 'A', savedAt: 5 };
      navData.notes['1:2'] = 'backup note'; settings.uiTheme = 'ocean'; focusData.timerRunning = true; focusData.timerEndAt = Date.now() + 1e6;`);
    const json = a.run('JSON.stringify(stableBackupObject())');
    a.close();
    const b = setup();
    b.w.__json = json;
    b.run(`navData.notes['1:2'] = 'newer note'; applyBackup(parseBackup(window.__json))`);
    assert.equal(b.run(`messageData.saved.m1.text`), 'hello');
    assert.equal(b.run(`navData.notes['1:2']`), 'newer note');
    assert.equal(b.run('settings.uiTheme'), 'ocean');
    assert.equal(b.run('focusData.timerRunning'), false, 'running timer not imported');
    assert.equal(b.saved.get('DiscordPowerTools:messageUtilitiesV1').saved.m1.text, 'hello');
    b.close();
  },
  'import rejects foreign files and strips unsafe values'() {
    const t = setup();
    for (const bad of ['nope', '[]', '{"product":"Other"}']) { t.w.__json = bad; assert.throws(() => t.run('parseBackup(window.__json)')); }
    t.w.__json = `{"product":"Discord PowerTools","messages":{"saved":{"__proto__":{"polluted":true},"x":{"key":"x","path":"//evil.test","text":{"a":1},"links":"no"}}},
      "media":{"saved":{"j":{"key":"j","url":"javascript:alert(1)"},"k":{"key":"k","url":"https://ok.test/a.png","messageLink":"javascript:alert(1)"}}}}`;
    t.run('applyBackup(parseBackup(window.__json))');
    assert.equal(t.run('({}).polluted'), undefined);
    assert.equal(t.run('messageData.saved.x.path'), ''); assert.equal(t.run('messageData.saved.x.text'), '');
    assert.deepEqual(plain(t.run('Object.keys(mediaData.saved)')), ['https://ok.test/a.png']);
    assert.equal(t.run(`mediaData.saved['https://ok.test/a.png'].messageLink`), '');
    t.run(`setDashboardTab('messages'); setDashboardTab('media')`);
    assert.equal(t.run('runtimeIssues.length'), 0);
    t.close();
  }
};

(async () => {
  let failed = 0;
  for (const [name, test] of Object.entries(cases)) {
    try { await test(); console.log(`ok   ${name}`); }
    catch (error) { failed++; console.log(`FAIL ${name}\n     ${String(error.message).split('\n')[0]}`); }
  }
  console.log(`${failed ? 'FAILED' : 'PASS'}: ${Object.keys(cases).length - failed}/${Object.keys(cases).length} regression cases`);
  process.exit(failed ? 1 : 0);
})();
