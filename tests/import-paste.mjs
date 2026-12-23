import assert from 'node:assert/strict';
import {loadFactory, deps, stubDom} from './support/factory-harness.mjs';

const dom = stubDom();
globalThis.document = dom.document;
const createImportDialog = await loadFactory('js/screens/import-dialog.js', 'createImportDialog');

async function pasteStep(readText, available = true) {
  const {$, document} = stubDom();
  globalThis.document = document;
  const toasts = [];
  createImportDialog(deps({$, clipboard:{available, readText}, toast:message => toasts.push(message),
    state:{languageOrder:['de'], targetLanguages:{}}}));
  await $('import-text').dispatch('click');
  const [group, , next] = $('import-body').children, [head, area] = group.children, button = head.children[1];
  const type = async (value, start = value.length, end = start) => {
    area.value = value; await area.dispatch('input'); area.selectionStart = start; area.selectionEnd = end;
  };
  let focused = 0;
  area.focus = () => { focused++; };
  return {area, button, next, toasts, type, focused:() => focused, paste:() => button.dispatch('click')};
}

{
  const step = await pasteStep(async () => 'Ein Satz.');
  await step.paste();
  assert.equal(step.area.value, 'Ein Satz.');
  assert.equal(step.next.disabled, false, 'pasted text can continue');
  await step.type('Anfang Ende', 7);
  await step.paste();
  assert.equal(step.area.value, 'Anfang Ein Satz.Ende', 'inserted at the cursor, nothing lost');
  await step.type('alt neu', 0, 3);
  await step.paste();
  assert.equal(step.area.value, 'Ein Satz. neu', 'a selection is replaced');
  assert.deepEqual(step.toasts, []);
  assert.equal(step.focused(), 0, 'pasting leaves the keyboard closed');
}
console.log('PASS paste inserts the clipboard at the cursor and keeps the rest');

for (const [name, readText] of [['empty', async () => '  '], ['refused', async () => { throw new Error('unavailable'); }]]) {
  const step = await pasteStep(readText);
  await step.type('Mein Text');
  await step.paste();
  assert.equal(step.area.value, 'Mein Text', `${name}: text is kept`);
  assert.equal(step.toasts.length, 1, `${name}: the learner is told`);
  assert.equal(step.focused(), 0, `${name}: the keyboard stays closed`);
}
console.log('PASS an empty or refused clipboard keeps the text and says so');

assert.equal((await pasteStep(async () => '', false)).button, undefined, 'no button that could do nothing');
console.log('PASS the paste button is left out where the clipboard cannot be read');

// The bridge decides where the button can work. Each host loads its own copy of js/bridge.js.
{
  const available = async (name, AndroidStorage, userAgent, clipboard = {readText() {}}) => {
    globalThis.window = {AndroidStorage, addEventListener() {}};
    Object.defineProperty(globalThis, 'navigator', {value:{userAgent, clipboard}, configurable:true});
    return (await import(`../js/bridge.js?host=${name}`)).clipboard.available;
  };
  assert.equal(await available('current', {readClipboardText() {}}, 'Android'), true, 'current App²');
  assert.equal(await available('older', {}, 'Linux; Android 16'), false, 'older App² for Android refuses the browser call');
  assert.equal(await available('ios', {}, 'iPhone'), true, 'iOS host uses the browser call');
  assert.equal(await available('browser', undefined, 'Android'), true, 'a browser');
  assert.equal(await available('none', undefined, 'Android', null), false, 'no clipboard API');
}
console.log('PASS clipboard availability by host');

// The text screens can fill the screen; other steps have no button, and each visit starts as a sheet.
{
  const {$, document} = stubDom();
  globalThis.document = document;
  createImportDialog(deps({$, clipboard:{available:false}, state:{languageOrder:['de'], targetLanguages:{}}}))
    .openImportDialog();
  const button = $('import-expand'), dialog = $('import-dialog');
  assert.equal(button.hidden, true, 'not on the chooser');
  await $('import-text').dispatch('click');
  assert.equal(button.hidden, false);
  await button.dispatch('click');
  assert.equal(dialog.dataset.expanded, 'true');
  assert.equal(button.attributes['aria-label'], 'Shrink');
  await button.dispatch('click');
  assert.equal(dialog.dataset.expanded, undefined);
  assert.equal(button.attributes['aria-label'], 'Expand to full screen');
  await button.dispatch('click');
  await $('import-back').dispatch('click');
  assert.equal(button.hidden, true);
  assert.equal(dialog.dataset.expanded, undefined, 'leaving the screen shrinks the sheet');
}
console.log('PASS the text screen expands and shrinks');
