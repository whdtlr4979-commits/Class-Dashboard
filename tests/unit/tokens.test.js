import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const css = () => readFileSync('css/tokens.css', 'utf8');

function token(name) {
  const m = css().match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  assert.ok(m, `token --${name} missing`);
  return m[1];
}

function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('tokens.css defines brand colors', () => {
  const s = css();
  for (const t of ['--rose-500: #d6336c', '--rose-400: #f06595', '--amber-400: #fcc419', '--tv-bg: #16121d']) {
    assert.ok(s.includes(t), t);
  }
});

test('font is self-hosted with fallbacks', () => {
  const s = css();
  assert.ok(s.includes('url("../fonts/PretendardVariable.woff2")'));
  assert.ok(s.includes('Malgun Gothic'));
  assert.ok(!s.includes('https://'));
  assert.ok(existsSync('fonts/PretendardVariable.woff2'));
});

test('both pages load tokens.css first', () => {
  for (const page of ['index.html', 'teacher.html']) {
    const html = readFileSync(page, 'utf8');
    const links = [...html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)].map((m) => m[1]);
    assert.equal(links[0], 'css/tokens.css', page);
    assert.ok(links.length >= 2, page);
  }
});

test('contrast is readable (Review Focus 4)', () => {
  assert.ok(contrast(token('tv-text'), token('tv-bg')) >= 7);
  assert.ok(contrast(token('tv-text'), token('tv-card')) >= 7);
  assert.ok(contrast('#ffffff', token('rose-500')) >= 4.5);
  assert.ok(contrast(token('tv-muted'), token('tv-bg')) >= 4.5);
  assert.ok(contrast('#1f1726', token('amber-400')) >= 4.5);
  assert.ok(contrast(token('ui-text'), token('ui-bg')) >= 7);
  assert.ok(contrast(token('ui-muted'), token('ui-card')) >= 4.5);
});
