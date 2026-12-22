import { describe, expect, it } from 'vitest';
import { attrs, escapeHtml, html, isSafeHtml, raw } from '../src/ui/html.js';

const text = h => String(h);

describe('escapeHtml', () => {
  it('escapes the five characters that matter in HTML text and attributes', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe('&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;');
  });

  it('turns null and undefined into an empty string and numbers into text', () => {
    expect(escapeHtml(null)).toBe('');
    expect(escapeHtml(undefined)).toBe('');
    expect(escapeHtml(0)).toBe('0');
  });
});

describe('html``', () => {
  it('escapes interpolated strings, in text and in attributes', () => {
    const evil = '"><img src=x onerror=alert(1)>';
    expect(text(html`<p title="${evil}">${evil}</p>`)).toBe(
      '<p title="&quot;&gt;&lt;img src=x onerror=alert(1)&gt;">&quot;&gt;&lt;img src=x onerror=alert(1)&gt;</p>',
    );
  });

  it('does not escape the literal parts of the template', () => {
    expect(text(html`<b>bold</b> & more`)).toBe('<b>bold</b> & more');
  });

  it('inserts the result of another html`` as markup, without escaping it twice', () => {
    const inner = html`<i>${'a & b'}</i>`;
    expect(text(html`<p>${inner}</p>`)).toBe('<p><i>a &amp; b</i></p>');
  });

  it('escapes a plain string that looks like markup', () => {
    expect(text(html`<p>${'<i>x</i>'}</p>`)).toBe('<p>&lt;i&gt;x&lt;/i&gt;</p>');
  });

  it('keeps numbers, including zero', () => {
    expect(text(html`${0}|${1.5}|${-2}`)).toBe('0|1.5|-2');
  });

  it('renders null, undefined and false as nothing, so conditions can be written inline', () => {
    const on = Math.random() < 2;
    const off = Math.random() > 2;
    expect(text(html`[${null}][${undefined}][${false}][${on && html`<b>x</b>`}][${off && html`<b>y</b>`}]`)).toBe(
      '[][][][<b>x</b>][]',
    );
  });

  it('joins arrays, escaping plain strings and keeping nested html``', () => {
    const list = ['<a>', html`<li>${'<b>'}</li>`, 3];
    expect(text(html`<ul>${list}</ul>`)).toBe('<ul>&lt;a&gt;<li>&lt;b&gt;</li>3</ul>');
  });

  it('handles nested arrays and empty arrays', () => {
    expect(text(html`${[[html`<i></i>`], []]}`)).toBe('<i></i>');
    expect(text(html`<ul>${[]}</ul>`)).toBe('<ul></ul>');
  });

  it('returns a value that is recognised as safe, and converts to a string for innerHTML', () => {
    const h = html`<p></p>`;
    expect(isSafeHtml(h)).toBe(true);
    expect(isSafeHtml('<p></p>')).toBe(false);
    expect(`${h}`).toBe('<p></p>');
  });

  it('cannot be fooled by an object that only looks like safe markup', () => {
    expect(text(html`${{ value: '<script>' }}`)).toBe('[object Object]');
    expect(text(html`${{ toString: () => '<script>' }}`)).toBe('&lt;script&gt;');
  });
});

describe('raw()', () => {
  it('marks trusted markup so it is inserted as is', () => {
    expect(text(html`<span>${raw('<svg></svg>')}</span>`)).toBe('<span><svg></svg></span>');
  });
});

describe('attrs()', () => {
  it('renders escaped attributes and bare boolean attributes', () => {
    expect(text(attrs({ 'data-id': 'a"b', hidden: true }))).toBe(' data-id="a&quot;b" hidden');
  });

  it('leaves out false, null and undefined, but keeps 0', () => {
    expect(text(attrs({ a: false, b: null, c: undefined, d: 0 }))).toBe(' d="0"');
  });

  it('refuses attribute names that could break out of the tag', () => {
    expect(() => attrs({ 'onclick="alert(1)" x': 'y' })).toThrow();
    expect(() => attrs({ '>': 'y' })).toThrow();
  });

  it('can be used inside a template', () => {
    expect(text(html`<button${attrs({ 'data-id': '<x>' })}>ok</button>`)).toBe('<button data-id="&lt;x&gt;">ok</button>');
  });
});
