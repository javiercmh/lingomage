// Explain and Define requests that found no connection, kept on their chapter version until they are answered or
// discarded, so they are still there after the app closes. Nothing is sent on its own: each has Retry.
// Stored as version.waiting, which story export leaves out.
import { t } from '../core/i18n.js';
import { bindConnectionText } from '../core/connection.js';
import { recoverySummary } from '../generation/generation-errors.js';
import { validTextRange } from './help-context.js';

const MAX_WAITING = 10;
const same = (a, b) => a.kind === b.kind && a.start === b.start && a.end === b.end && (a.helpId || '') === (b.helpId || '');

export function addWaiting(version, entry) {
  version.waiting = [...(version.waiting || []).filter(item => !same(item, entry)), entry].slice(-MAX_WAITING);
}
// Removes the request this answer or Discard belongs to; returns a function that puts the list back.
export function removeWaiting(version, entry) {
  const before = version.waiting;
  if (!before?.some(item => same(item, entry))) return () => {};
  const rest = before.filter(item => !same(item, entry));
  if (rest.length) version.waiting = rest; else delete version.waiting;
  return () => { version.waiting = before; };
}
// Only what still fits the text, and the explanation a follow-up belongs to, can be asked again.
export function waitingRequests(chapter, version) {
  return (version.waiting || []).filter(entry => validTextRange(version.story || '', entry.start, entry.end)
    && version.story.slice(entry.start, entry.end) === entry.passage
    && (!entry.helpId || chapter.help?.some(item => item.id === entry.helpId)));
}
export function waitingCard(entry, { retry, discard }) {
  const card = document.createElement('section'); card.className = 'recovery-panel recovery-neutral help-request-recovery waiting-help';
  const quote = document.createElement('p'); quote.className = 'help-question help-text-selectable';
  quote.textContent = entry.followUp ? `${entry.passage} — ${entry.followUp}` : entry.passage;
  const note = document.createElement('p'); note.setAttribute('role', 'status');
  const kind = entry.kind === 'define' ? 'define' : entry.action === 'detail' ? 'detail' : 'explain';
  bindConnectionText(note, () => recoverySummary({ id: entry.createdAt, kind, error: entry.failure.message, failure: entry.failure }));
  const actions = document.createElement('div'); actions.className = 'recovery-actions';
  for (const [label, run] of [[t('Retry'), retry], [t('Discard'), discard]]) {
    const button = document.createElement('button'); button.type = 'button'; button.className = 'secondary-btn'; button.textContent = label;
    button.addEventListener('click', run); actions.append(button);
  }
  card.append(quote, note, actions);
  return card;
}
