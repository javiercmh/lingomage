import { localize, t } from '../core/i18n.js';
import { connectionError, offline } from '../core/connection.js';
import { pathLabel, continueChapterNumber } from '../core/story-model.js';
import { levelName } from '../core/story-ideas.js';
// Background work that Android or the operation session did not allow to continue. Local pause
// (background_paused) means the page was hidden and no session was held, so no host call was made.
const BACKGROUND_CODES = new Set(['background_service', 'background_paused', 'session_idle', 'session_timeout', 'session_ended']);
const HOST_REASON_CODES = new Set(['response_too_large', 'incomplete', 'timeout']);
export const REFUSED_MESSAGE = 'The AI service declined this request. Try again, or change the request.';
// Where the learner typed nothing that could be changed.
export const REFUSED_RETRY_MESSAGE = 'The AI service declined this request. Try again.';
const SAVED = ' Steps that finished earlier are saved.';
// The host refused the start because other work holds its background session, possibly with no request running.
const BUSY_REASON = 'LingoMage is still busy with an earlier request in the background. Cancel it from its notification or close the other LingoMage window, then tap Retry.';
const BACKGROUND_REASONS = {
  background_service: `Android could not keep background work running.${SAVED}`,
  background_paused: `LingoMage was in the background when the next step was due, so it did not start.${SAVED}`,
  session_idle: `Background work was released after a pause without a running step, so it could not continue.${SAVED}`,
  session_timeout: `Background work stopped at a time limit. A step in progress was stopped.${SAVED}`,
  session_ended: `The background session for this operation had ended.${SAVED}`
};

// Store only bounded diagnostics, never request payloads or host identifiers.
export function failureInfo(error, stage, phase = '') {
  const message = String(error?.message || 'Unknown error').replace(/https?:\/\/\S+|Bearer\s+\S+|(?:token|api[_-]?key|authorization|request[_ -]?id|session[_ -]?id|account[_ -]?id)\s*[:=]\s*\S+/gi, '').replace(/\[redacted\]/gi, '').replace(/[ \t]+/g, ' ').trim().slice(0, 1500) || 'The request could not complete.';
  const code = /^[a-z_]{1,40}$/.test(error?.code || '') ? error.code : '';
  let category = 'internal';
  // Before the message patterns: a provider's own words must not decide what a refusal is.
  if (code === 'refused') category='refused';
  else if (code === 'session_cancelled' || (!HOST_REASON_CODES.has(code) && /cancel/i.test(message))) category='cancelled';
  else if (BACKGROUND_CODES.has(code)) category='background';
  else if (phase === 'release' || phase === 'cancel') category='release';
  else if (phase === 'checkpoint') category='storage';
  // Before the message patterns: "check your internet connection" is not a setup problem.
  else if (connectionError(error)) category='connection';
  else if ((!HOST_REASON_CODES.has(code) && /save|persist|storage|write/i.test(message))) category='storage';
  // not_found also means a wrong owner, an acknowledged request or a reload, so it is never diagnosed as a crash.
  else if (code === 'not_found') category='unavailable';
  else if (HOST_REASON_CODES.has(code)) category='service';
  else if (/provider|model|connect|Choose a reading level|older app definition|destination|source explanation changed/i.test(message)) category='configuration';
  else if (/AI response|JSON|glossary|vocabulary note|reading|kanji|invalid.*output/i.test(message)) category='validation';
  else if (code || /service|network|timeout|fetch/i.test(message)) category='service';
  return {category,stage,phase,code,message,...(category === 'connection' && offline() ? {offline:true} : {})};
}
// For text that is not repainted when the connection changes, so it has to stay true either way.
export const UNREACHABLE_MESSAGE = 'The AI service could not be reached. Check your connection and try again.';
// A request that could not reach its service waits for the learner; it is not presented as a failure of the app.
export function connectionReason(failure) {
  if (offline()) return 'You’re offline. Try again when the connection is back.';
  if (failure?.offline) return 'You’re back online. You can try again now.';
  return UNREACHABLE_MESSAGE;
}
export const connectionHeading = failure => t(offline() ? 'Waiting for a connection' : failure?.offline ? 'Back online' : 'Couldn’t connect');
// Reader status bar line for a stopped request; `fallback` for every other failure.
export const stoppedStatus = (error, fallback) => connectionError(error)
  ? { phase:'error', connection:true, message:t(offline() ? 'Waiting for a connection.' : 'Couldn’t connect.') }
  : { phase:'error', connection:false, message:fallback };
// Whether the learner can change what was asked: a story or chapter request that was refused or answered unusably,
// while no chapter text has been shown to the learner yet.
export const editableRequest = (op, failure) => ['create','continue','rewrite'].includes(op?.kind) && !op.earlyApplied && !op.discardRequested
  && ['plan','prose','draft','edit','polish'].includes(op.stage) && (['refused','validation'].includes(failure?.category) || ['invalid_json','invalid_response'].includes(failure?.code));
// Identify the captured destination, rather than whichever chapter the learner is now viewing.
export function operationLabel(op, stories = [], languageName = '') {
  if (!op) return '';
  if (op.kind === 'create') return `${localize(`New ${languageName || op.language || ''} story`)}${op.input?.difficulty ? ` · ${levelName(op.language, op.input.difficulty)}` : ''}`;
  const story=stories.find(item=>item.id === op.target?.storyId);
  const path=story?.paths?.find(item=>item.id === op.target?.pathId)
    || (op.kind === 'examples' || op.kind === 'notes' ? story?.paths?.find(item=>item.entries.some(entry=>entry.chapterId === op.target?.chapterId && entry.versionId === op.target?.versionId)) : null);
  const entries=op.target?.entries || path?.entries;
  const continueMode=op.kind === 'continue' ? (op.target?.continueMode || 'append') : '';
  const chapterNum=op.kind === 'continue' && op.target?.entries ? continueChapterNumber(op) : -1;
  const index=op.kind === 'continue' ? (chapterNum > 0 ? chapterNum - 1 : -1)
    : op.kind === 'rewrite' ? (Number.isInteger(op.target?.index) ? op.target.index : -1)
    : path ? path.entries.findIndex(entry=>entry.chapterId === op.target?.chapterId && entry.versionId === op.target?.versionId)
    : story && !story.chapters?.length ? 0 : -1;
  const action=op.kind === 'continue'
    ? ({branch:'New storyline for',replace:'Replacing'}[continueMode] || 'Continuing')
    : ({rewrite:'Rewriting',examples:'Examples for',notes:'Vocabulary notes for'}[op.kind] || 'Generating');
  const destination=story ? `“${story.title || 'Untitled story'}”` : 'a saved story';
  const replaceEnd=continueMode === 'replace' && entries ? entries.length : -1;
  const chapterLabel=index >= 0 ? (replaceEnd > index + 1 ? ` · ${localize(`Chapters ${index + 1}–${replaceEnd}`)}` : ` · ${localize(`Chapter ${index + 1}`)}`) : '';
  return `${localize(`${action} ${destination}`)}${chapterLabel}${story?.paths?.length > 1 && path ? ` · ${pathLabel(story, path)}` : ''}`;
}

export const discardFailureMessage = op => localize(englishDiscardFailure(op));
function englishDiscardFailure(op) {
  const failure=op?.failure;
  if (failure?.category === 'storage' || failure?.phase === 'checkpoint') return "Couldn't remove saved progress. Try again.";
  if (failure?.phase === 'cancel') return "Couldn't stop the AI request. Try again.";
  if (failure?.phase === 'release') return "Couldn't clear the finished AI request. Try again.";
  return 'The AI request or saved progress still needs to be cleared. Try again.';
}

// Rate limits (code usage_limit). Refused at start, before any inference, or during a request.
// During a request: the provider's rate limit or quota; for ChatGPT plans the two look the same.
function usageLimitReason(op, failure) {
  const parts = Object.entries(op.parallel || {}).filter(([name]) => name === 'notes' || name.startsWith('notes-'));
  const saved = parts.length > 1 ? ` ${parts.filter(([, part]) => part.done).length} of ${parts.length} note parts are saved.` : SAVED;
  if (failure.phase === 'start') return `The AI service reported a rate limit, so the next step did not start.${saved} Wait a minute, then tap Resume. If it keeps happening, turn off Settings → Advanced → Allow concurrent requests.`;
  const message = failureInfo(new Error(failure.message), op.stage).message;
  return `The AI service reported a rate limit or usage limit: ${message}${saved} Resume ${parts.length > 1 ? 'runs the missing parts one at a time' : 'runs the unfinished step again'}; if the limit is your plan's quota, it fails again until the quota resets.`;
}
export const recoverySummary = op => localize(englishSummary(op));
function englishSummary(op) {
  const names={create:'Story generation',continue:'Story continuation',rewrite:'Chapter rewrite',examples:'Example generation',notes:'Vocabulary notes rebuild',explain:'Explanation',initial:'Explanation',detail:'Explain further',define:'Vocabulary note',question:'Question',check:'Answer check'};
  const stages={context:'story context',plan:'language planning',prose:'writing',draft:'writing',edit:'writing',polish:'writing',notes:'vocabulary notes',readings:'Japanese readings',enrich:op.parallel && !Object.keys(op.parallel).some(name => name === 'readings' || name.startsWith('readings-')) ? 'vocabulary notes' : 'vocabulary notes and readings',ready:'saving',applied:'finishing the request',setup:'setup',detail:'more detail',initial:'explanation'};
  if (op.discardRequested) return englishDiscardFailure(op);
  if (!op.error) return 'An unfinished request has saved progress. Resume it or discard this attempt.';
  const failure=op.failure || failureInfo(new Error(op.error),op.stage);
  const message=failureInfo(new Error(failure.message),op.stage).message;
  const genericInvalidRequest=!message || /^(?:Invalid request\.?|Unknown error|The request could not complete\.)$/i.test(message);
  const invalidRequestReason=failure.code === 'invalid_request'
    ? (!genericInvalidRequest ? message
      : op.config && !String(op.config.model || '').trim() ? 'No AI model is selected. Open Settings and choose an AI model, then tap Retry.'
      : 'The AI request was rejected as invalid.')
    : '';
  const reason=(failure.category === 'background' && BACKGROUND_REASONS[failure.code]) || (failure.code === 'usage_limit' && usageLimitReason(op, failure)) || invalidRequestReason || (failure.code === 'request_in_progress' && BUSY_REASON) || (failure.category === 'connection' && connectionReason(failure)) || {refused:['detail','check'].includes(op.kind) || editableRequest(op, failure) ? REFUSED_MESSAGE : REFUSED_RETRY_MESSAGE,background:`Background work could not continue.${SAVED}`,unavailable:`The request or background session is no longer available. Earlier steps remain saved; Retry runs the unfinished step again.`,service:HOST_REASON_CODES.has(failure.code) ? message : 'The AI service could not complete the request.',validation:'The AI response did not meet the required format or language checks.',storage:'The response or progress could not be saved.',release:'The response is preserved, but the AI request could not be finished.',configuration:message,cancelled:'The request was canceled.',internal:'An unexpected app error stopped the request.'}[failure.category] || 'The request stopped.';
  const preserved=op.prose ? ' The text written so far is saved.' : op.result ? ' The finished text is saved.' : '';
  const resends=!['usage_limit','request_in_progress'].includes(failure.code) ? Number(op.retried?.[failure.stage]) || 0 : 0;
  const resent=resends ? ` LingoMage already retried this step automatically ${resends === 1 ? 'once' : `${resends} times`}${failure.code === 'invalid_json' ? ', and every reply was unreadable' : ''}.` : '';
  // Offline is a wait, not a stopped step. Unreachable while online is reported like any other stop, below.
  if (failure.category === 'connection' && (offline() || failure.offline)) return `${connectionReason(failure)}${op.id ? ' Your request is saved.' : ''}${resent}${preserved}`;
  return `${names[op.kind] || 'Generation'} stopped${stages[op.stage] ? ` during ${stages[op.stage]}` : ''}. ${reason}${resent}${preserved}`;
}
export function appendFailureDetails(box, failure) {
  const details=document.createElement('details'); details.className='failure-details';
  const summary=document.createElement('summary'); summary.textContent=t('Technical details');
  const text=document.createElement('pre'); text.textContent=[failure.stage && `Stage: ${failure.stage}`,failure.phase && `Operation: ${failure.phase}`,failure.code && `Code: ${failure.code}`,failureInfo(new Error(failure.message),failure.stage).message].filter(Boolean).join('\n');
  details.append(summary,text); box.append(details);
}
