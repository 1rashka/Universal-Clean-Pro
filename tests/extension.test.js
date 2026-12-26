const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const chromeDir = path.join(__dirname, '..', 'src-chrome');
const firefoxDir = path.join(__dirname, '..', 'src-firefox');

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
    assert.ok(Array.isArray(rules), 'rules.json должен быть массивом');
    const ids = new Set();
    for (const r of rules) {
      assert.equal(typeof r.id, 'number');
      assert.ok(!ids.has(r.id), `Дубль ID: ${r.id}`);
      ids.add(r.id);
    }
  }
});

test('3. Синтаксис JS и отсутствие eval/new Function', () => {
  for (const dir of [chromeDir, firefoxDir]) {
    for (const file of fs.readdirSync(dir).filter(f => f.endsWith('.js'))) {
      const code = fs.readFileSync(path.join(dir, file), 'utf8');
      assert.doesNotThrow(() => new vm.Script(code, { filename: file }), `Ошибка синтаксиса в ${file}`);
      assert.ok(!/\beval\s*\(/.test(code), `Найден eval() в ${file}`);
      assert.ok(!/\bnew\s+Function\s*\(/.test(code), `Найден new Function() в ${file}`);
    }
  }
});

test('4. Защита от регрессий (Google textarea, sdamgia, www, имя бэкапа)', () => {
  const scanner = fs.readFileSync(path.join(chromeDir, 'scanner.js'), 'utf8');
  assert.ok(scanner.includes('textarea'), 'Нет защиты textarea');
  assert.ok(scanner.includes('function isInfoAboutAdsLink'), 'Нет isInfoAboutAdsLink');

  const sdamgia = fs.readFileSync(path.join(chromeDir, 'sdamgia-clean.js'), 'utf8');
  assert.ok(sdamgia.includes('DOMContentLoaded'), 'Нет ожидания DOMContentLoaded');

  const sandbox = fs.readFileSync(path.join(chromeDir, 'sandbox.js'), 'utf8');
  assert.ok(sandbox.includes("replace(/^www\\./, '')"), 'Нет нормализации www.');

  const popup = fs.readFileSync(path.join(chromeDir, 'popup.js'), 'utf8');
  assert.ok(popup.includes('`ucp-backup-v${chrome.runtime.getManifest().version}.json`'), 'Неверный шаблон имени бэкапа');
});