// The story context of a Continue or Rewrite (PED-003): memory of the earlier chapters, their recent prose and the
// chapter being rewritten. It is all derived from the request's kind and target, so a saved request can prepare it
// again later; summaries already saved on the story are reused.

// The chapters the new one follows.
export const contextEntries = (kind, target) => kind === 'continue'
  ? (target.continueMode && target.continueMode !== 'append' ? target.baseEntries : target.entries)
  : target.entries.slice(0, target.index);

export async function storyContext({ normalizeChapters, prepareStoryMemory, recentProse }, story, kind, target, loading, config, requestHost) {
  const entries = contextEntries(kind, target);
  const storyMemory = await prepareStoryMemory(story, entries, loading, config, requestHost);
  const versionOf = (chapterId, versionId) => normalizeChapters(story).find(chapter => chapter.id === chapterId).versions.find(version => version.id === versionId);
  const prior = entries[entries.length - 1];
  const fields = { storyMemory, recentProse: prior ? recentProse(versionOf(prior.chapterId, prior.versionId).story) : '' };
  if (kind === 'rewrite') { const source = versionOf(target.chapterId, target.sourceVersionId); fields.currentChapter = { title: source.title, story: source.story }; }
  return fields;
}

// The saved "context" step of an operation (js/generation/generation-pipeline.js): {done, cancel}. Its summary
// requests are reader requests, so cancelling presses their own cancel control, kept in a detached host.
export function createContextStep({ state, normalizeChapters, prepareStoryMemory, recentProse, releaseSavedInference, releaseInvalidReaderResponse }) {
  return op => {
    const host = document.createElement('span');
    if (!Array.isArray(op.timings)) op.timings = [];
    const signal = { stopped: false, cancelledByUser: false, timings: op.timings };
    async function prepare() {
      const story = state.stories.find(item => item.id === op.target.storyId);
      if (!story) throw new Error('The destination story no longer exists. Discard this operation.');
      await releaseSavedInference();
      let loading = state.activeChapterRequest?.storyId === story.id ? state.activeChapterRequest.loading : null;
      if (!loading) { loading = document.createElement('div'); loading.append(document.createElement('strong')); }
      try { return await storyContext({ normalizeChapters, prepareStoryMemory, recentProse }, story, op.kind, op.target, loading, { ...op.config.memory, signal }, host); }
      catch (error) {
        try { await releaseInvalidReaderResponse(); } catch { /* the next request releases it first */ }
        throw error;
      }
    }
    return { done: prepare(), cancel() { signal.cancelledByUser = true; host.querySelector('.reader-ai-cancel')?.click(); } };
  };
}
