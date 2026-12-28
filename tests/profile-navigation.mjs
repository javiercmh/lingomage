import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadFactory, deps, stubDom} from './support/factory-harness.mjs';

// Static contract for the Profile reorganization: three tabs, one Profile page (progress before the My languages row)
// and a separate Settings view reached from Profile. Visual and interaction checks are manual.
const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const appJs = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8');

const tabs = [...html.matchAll(/<button class="tab[^"]*" data-view="([^"]+)"/g)].map(match => match[1]);
assert.deepEqual(tabs, ['create', 'library', 'profile'], 'bottom navigation is Create, Library, Profile');
assert.ok(!html.includes('id="view-stats"') && !html.includes('data-view="settings"'), 'Stats and Settings are not tabs');

const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
assert.equal(ids.length, new Set(ids).size, 'element ids are unique');

const profile = html.slice(html.indexOf('id="view-profile"'), html.indexOf('id="view-insights"'));
const settings = html.slice(html.indexOf('id="view-settings"'), html.indexOf('</main>'));
const at = (text, needle) => { const index = text.indexOf(needle); assert.ok(index >= 0, `missing ${needle}`); return index; };
assert.ok(at(profile, 'id="my-lookups"') < at(profile, 'id="profile-languages-link"'), 'progress precedes the My languages row');
for (const id of ['open-settings', 'open-insights', 'usage-notice', 'week-content']) at(profile, `id="${id}"`);
for (const id of ['target-language-options', 'target-language-add', 'language-order-status', 'explanation-language']) at(settings, `id="${id}"`);
assert.match(profile, /id="open-settings"[^>]*aria-label="Settings"/, 'gear has an accessible name');
for (const id of ['settings-back', 'story-model-open', 'light-model-open', 'ai-setup']) at(settings, `id="${id}"`);
assert.match(settings, /Back to Profile/);
assert.ok(!profile.includes('target-language-options'), 'language controls live on the Settings page only');
assert.ok(!/avatar|identity/i.test(profile), 'no avatar or identity banner');

assert.match(appJs, /name === 'settings' \|\| name === 'insights' \? 'profile'/, 'Settings and Reading insights keep the Profile tab current');

{
  const createModelSettings = await loadFactory('js/generation/model-settings.js', 'createModelSettings');
  const dom = stubDom();
  const opened = [];
  createModelSettings(deps({ $: dom.$, openLanguages(view, trigger) { opened.push([view, trigger.id]); } }, { strict: true }));
  const links = ['language-settings-open', 'create-languages-manage', 'create-languages-footer-link'];
  for (const id of links) await dom.$(id).dispatch('click');
  assert.deepEqual(opened, links.map(id => ['create', id]), 'the Create links open My languages and remember where from');
}

{
  const createLanguagesPage = await loadFactory('js/screens/languages-page.js', 'createLanguagesPage');
  const dom = stubDom();
  const calls = [];
  window.scrollY = 480;
  window.scrollTo = (x, y) => calls.push(['scroll', y]);
  const page = createLanguagesPage(deps({ $: dom.$, setView(name) { calls.push(['view', name]); }, showSettingsPage(name) { calls.push(['page', name]); } }, { strict: true }));
  assert.equal(page.returnToOrigin(), false, 'opened from Settings, Back is the ordinary Settings Back');
  const trigger = dom.$('profile-languages-link');
  trigger.getClientRects = () => [{}];
  let focused = null;
  for (const id of ['profile-languages-link', 'create-story-settings']) dom.$(id).focus = () => { focused = id; };
  page.openLanguages('profile', trigger);
  assert.equal(page.originView(), 'profile');
  calls.length = 0;
  assert.equal(page.returnToOrigin(), true);
  assert.deepEqual(calls, [['page', 'overview'], ['view', 'profile'], ['scroll', 480]]);
  assert.equal(focused, 'profile-languages-link', 'focus returns to the link');
  page.openLanguages('create', dom.$('create-languages-footer-link'));
  page.returnToOrigin();
  assert.equal(focused, 'create-story-settings', 'a link that is gone hands focus to Story settings');
  dom.$('insights-title').focus = () => { focused = 'insights-title'; };
  page.openLanguages('insights', dom.$('insights-hidden-languages'));
  page.returnToOrigin();
  assert.equal(focused, 'insights-title', 'once no language is hidden, the note is gone and the heading takes focus');
  page.openLanguages('profile', trigger);
  page.forgetOrigin();
  assert.equal(page.returnToOrigin(), false);
}

{
  const createCheckpointRecovery = await loadFactory('js/generation/checkpoint-recovery.js', 'createCheckpointRecovery');
  const dom = stubDom();
  const op = { kind: 'create', stage: 'prose', language: 'ja', input: { difficulty: 'N5' }, error: 'Interrupted' };
  const { renderCheckpointRecovery } = createCheckpointRecovery(deps({
    $: dom.$,
    LANGUAGES: { ja: 'Japanese' },
    state: { stories: [], readerEditDraft: null },
    runtime: { pipeline: { records: [op], busy: false }, readerGeneration: null, backgroundRun: null },
    setScopeDisabled() {},
    renderChapterNotes() {}, renderChapterBrief() {}, renderReaderGeneration() {}
  }, { strict: true }));
  renderCheckpointRecovery();
  assert.equal(dom.$('checkpoint-recovery-profile').hidden, false, 'checkpoint recovery renders in Profile');
  assert.ok(dom.$('checkpoint-recovery-profile').children.length > 0);
}

console.log('PASS profile navigation structure');
