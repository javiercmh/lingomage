// Reader ⋮ → Report content, through the production factory.
import assert from 'node:assert/strict';
import { deps, loadFactory, stubDom } from './support/factory-harness.mjs';

const createReaderControls = await loadFactory('js/reader/reader-controls.js', 'createReaderControls');
const dom = stubDom(), opened = [];
dom.document.addEventListener ??= () => {};
dom.document.createElement = () => ({ click() { opened.push(this); } });
globalThis.document = dom.document;
let closed = 0;
createReaderControls(deps({ $: dom.$, state: {}, readerPanels: { initialize() {} }, closeReaderActions: () => closed++,
  readerStory: () => ({ language: 'de-AT', title: 'Geheim' }) }));
await dom.$('reader-report').dispatch('click');

assert.equal(opened.length, 1);
const url = new URL(opened[0].href);
assert.equal(url.origin + url.pathname, 'https://github.com/javiercmh/lingomage/issues/new');
assert.equal(opened[0].target, '_blank');
assert.match(url.searchParams.get('body'), /de-AT/);
assert.doesNotMatch(opened[0].href, /Geheim/);
assert.equal(closed, 1);
console.log('PASS report content: prefilled public issue, no story text');
