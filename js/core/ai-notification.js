// Presentation text for the native "AI request in progress" notification. App² shows it beside the
// host-derived app name. It never feeds prompts, prompt versions or saved records.
// Kept short: the title names the step. It never promises that the whole operation finishes while
// LingoMage is in the background (the web steps between requests run only while Android lets the page run).
import { t } from './i18n.js';
const BODY = t('Working now.');
const STAGES = {
  plan: t('Planning your story'),
  notes: t('Writing vocabulary notes'),
  readings: t('Adding readings')
};
const PROSE = {
  create: t('Writing your story'),
  continue: t('Writing the next chapter'),
  rewrite: t('Rewriting this chapter'),
  examples: t('Writing examples')
};
const OTHER = {
  explain: t('Explaining your selection'),
  define: t('Writing a vocabulary note'),
  question: t('Writing a question'),
  check: t('Checking your answer'),
  summary: t('Preparing story context'),
  photo: t('Reading your photos'),
  'memory-compact': t('Condensing story memory')
};

export function aiNotification(kind, stage = 'prose') {
  const title = ['draft', 'prose', 'edit', 'polish'].includes(stage) ? (PROSE[kind] || OTHER[kind]) : (STAGES[stage] || OTHER[kind]);
  return { title: title || t('Working on your story'), body: BODY };
}
