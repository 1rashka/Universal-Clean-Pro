const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const chromeDir = path.join(__dirname, '..', 'src-chrome');
const firefoxDir = path.join(__dirname, '..', 'src-firefox');

function loadFunctions(filePath, fnNames) {
  const code = fs.readFileSync(filePath, 'utf8');
  const exportTail = `\n;globalThis.__exports = { ${fnNames.join(', ')} };`;
  const sandbox = {
    URL, Set, Map, Array, Object, String, Number, Boolean, RegExp, Math, Date, JSON, console,
    location: { hostname: 'example.com', href: 'https://example.com' },
    document: {
      documentElement: { classList: { contains: () => false, add: () => {}, remove: () => {} } },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {}
    },
    window: { top: null, self: null, addEventListener: () => {} },
    chrome: {
      runtime: { id: 'test-id', getManifest: () => ({ version: '7.20.0' }), onInstalled: { addListener: () => {} }, onStartup: { addListener: () => {} }, onMessage: { addListener: () => {} }, sendMessage: () => Promise.resolve() },
      storage: { local: { get: (_, cb) => cb && cb({}), set: (_, cb) => cb && cb() }, session: { get: (_, cb) => cb && cb({}), set: (_, cb) => cb && cb() }, onChanged: { addListener: () => {} } },
      declarativeNetRequest: { updateDynamicRules: async () => {}, getDynamicRules: async () => [] },
      tabs: { onRemoved: { addListener: () => {} }, onUpdated: { addListener: () => {} }, query: () => {} },
      action: { setBadgeText: () => {}, setBadgeBackgroundColor: () => {}, setIcon: () => {} }
    },
    setInterval: () => {}, clearInterval: () => {}, setTimeout: () => {}, clearTimeout: () => {},
    MutationObserver: class { observe() {} disconnect() {} }
  };
  sandbox.window.top = sandbox.window.self = sandbox.window;
  vm.createContext(sandbox);
  vm.runInContext(code + exportTail, sandbox);
  return sandbox.__exports;
}

test('1. Manifest V3 и все файлы из него существуют', () => {
  for (const dir of [chromeDir, firefoxDir]) {
    const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.manifest_version, 3);
    for (const cs of manifest.content_scripts) {
      for (const f of [...(cs.js || []), ...(cs.css || [])]) {
        assert.ok(fs.existsSync(path.join(dir, f)), `Не найден файл ${f}`);
      }
    }
  }
});

test('2. rules.json — строгий массив правил без дублей ID', () => {
  for (const dir of [chromeDir, firefoxDir]) {
    const rules = JSON.parse(fs.readFileSync(path.join(dir, 'rules.json'), 'utf8'));
    assert.ok(Array.isArray(rules));
    const ids = new Set();
    for (const r of rules) {
      assert.equal(typeof r.id, 'number');
      assert.ok(!ids.has(r.id), `Дубль ID: ${r.id}`);
      ids.add(r.id);
    }
  }
});

test('3. Синтаксис JS и политика безопасности (без eval / new Function)', () => {
  for (const dir of [chromeDir, firefoxDir]) {
    for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
      const code = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.doesNotThrow(() => new vm.Script(code, { filename: file }));
      assert.ok(!/\beval\s*\(/.test(code));
      assert.ok(!/\bnew\s+Function\s*\(/.test(code));
    }
  }
});

test('4. Юнит-тест sanitizeDomainList и matchDomain (background.js)', () => {
  const { sanitizeDomainList, matchDomain } = loadFunctions(
    path.join(chromeDir, 'background.js'),
    ['sanitizeDomainList', 'matchDomain']
  );

  const cleaned = sanitizeDomainList([
    '  https://example.com  ',
    'sub.site.ru',
    'ru',               // слишком короткий публичный TLD — должен отсеяться
    'com.tr',           // двухсоставной суффикс — должен отсеяться
    'bad..domain.com',  // невалидный синтаксис
    'javascript:alert(1)',
    'example.com'       // дубликат
  ]);
  assert.deepEqual(cleaned, ['example.com', 'sub.site.ru']);

  assert.equal(matchDomain('mail.ru', 'mail.ru'), true);
  assert.equal(matchDomain('news.mail.ru', 'mail.ru'), true);
  assert.equal(matchDomain('evilmail.ru', 'mail.ru'), false);
});

test('5. Юнит-тест parseValidDomain (popup.js)', () => {
  const { parseValidDomain } = loadFunctions(
    path.join(chromeDir, 'popup.js'),
    ['parseValidDomain']
  );

  assert.equal(parseValidDomain('https://avito.ru'), 'avito.ru');
  assert.equal(parseValidDomain('sub.domain.co.uk'), 'sub.domain.co.uk');
  assert.equal(parseValidDomain('co.uk'), null);
  assert.equal(parseValidDomain('127.0.0.1'), null);
  assert.equal(parseValidDomain('<script>alert(1)</script>'), null);
});

test('6. Юнит-тест extractBaseInfo, levenshtein и checkSiteSafety (phishing.js)', () => {
  const { extractBaseInfo, levenshtein, checkSiteSafety } = loadFunctions(
    path.join(chromeDir, 'phishing.js'),
    ['extractBaseInfo', 'levenshtein', 'checkSiteSafety']
  );

  assert.equal(levenshtein('sberbank', 'sberbank'), 0);
  assert.equal(levenshtein('sberbank', 'sberbnak'), 2);

  const base = extractBaseInfo('online.sberbank.ru');
  assert.equal(base.baseDomain, 'sberbank.ru');
  assert.equal(base.baseName, 'sberbank');

  // Официальный домен и сторонний блог на github.io должны быть безопасны (A5)
  assert.equal(checkSiteSafety('https://sberbank.ru', false).status, 'safe');
  assert.equal(checkSiteSafety('https://github.io', false).status, 'safe');
  assert.equal(checkSiteSafety('https://github.io', false).status, 'safe');

  // Клон с опечаткой или поддомен-маскировка должны ловиться
  assert.equal(checkSiteSafety('https://sberbnak.ru', true).status, 'danger');
  assert.equal(checkSiteSafety('https://evil-login.xyz', false).status, 'danger');
});

test('7. Защита от регрессий (Google textarea, sdamgia DOMContentLoaded, имя бэкапа)', () => {
  const scanner = fs.readFileSync(path.join(chromeDir, 'scanner.js'), 'utf8');
  assert.ok(scanner.includes('textarea'));
  assert.ok(scanner.includes('function isInfoAboutAdsLink'));

  const sdamgia = fs.readFileSync(path.join(chromeDir, 'sdamgia-clean.js'), 'utf8');
  assert.ok(sdamgia.includes('DOMContentLoaded'));

  const popup = fs.readFileSync(path.join(chromeDir, 'popup.js'), 'utf8');
  assert.ok(popup.includes('`ucp-backup-v${chrome.runtime.getManifest().version}.json`'));
});