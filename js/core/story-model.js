// Additive legacy interpretation; paths pin exact versions (PED-003).
import { t } from './i18n.js';
export function pruneStoryContent(story, normalizeChapters) {
  const used = new Map();
  for (const path of story.paths) for (const entry of path.entries) {
    if (!used.has(entry.chapterId)) used.set(entry.chapterId, new Set());
    used.get(entry.chapterId).add(entry.versionId);
  }
  story.chapters = normalizeChapters(story).filter(chapter => used.has(chapter.id)).map(chapter => {
    const versions = used.get(chapter.id);
    return { ...chapter, versions: chapter.versions.filter(version => versions.has(version.id)),
      activeVersionId: versions.has(chapter.activeVersionId) ? chapter.activeVersionId : [...versions][0],
      help: (chapter.help || []).filter(item => !item.versionId || versions.has(item.versionId)) };
  });
  story.memories = (story.memories || []).filter(record => Array.isArray(record.lineage) && record.lineage.length && story.paths.some(path =>
    record.lineage.length <= path.entries.length && record.lineage.every((id, index) => path.entries[index].versionId === id)));
  if (Array.isArray(story.bookmarks)) story.bookmarks = story.bookmarks.filter(mark => used.get(mark?.chapterId)?.has(mark.versionId));
  if (story.memoryRebuild && !story.paths.some(path => story.memoryRebuild.entries.length <= path.entries.length && story.memoryRebuild.entries.every((entry, index) => path.entries[index].versionId === entry.versionId))) story.memoryRebuild = null;
  const path = story.paths.find(item => item.id === story.activePathId) || story.paths[0];
  const first = path.entries[0], chapter = story.chapters.find(item => item.id === first.chapterId), version = chapter.versions.find(item => item.id === first.versionId);
  // An imported text's own title, or one the learner chose, is not its first chapter's.
  if (story.source !== 'text' && !story.customTitle) story.title = version.title;
  for (const key of ['story', 'glossary', 'titleSegments', 'storySegments', 'providerId', 'model', 'promptVersion']) story[key] = version[key];
  story.activeVersionId = version.id;
}

export function createStoryModel({state, readerStory}) {
  function normalizeChapters(story) {
    if (Array.isArray(story.chapters) && story.chapters.length) return story.chapters;
    const version = { id: `legacy-${story.id}`, title: story.title || '', story: story.story || '', titleSegments: story.titleSegments || null, storySegments: story.storySegments || null, glossary: story.glossary || [], createdAt: story.createdAt, promptVersion: story.promptVersion, providerId: story.providerId, model: story.model };
    return [{ id: `chapter-${story.id}`, activeVersionId: version.id, versions: [version], prompt: '', help: [] }];
  }
  // PED-003: paths pin exact versions; memory never mixes alternate histories.
  function ensureStoryPaths(story) {
    if (story.paths?.length) { initializePathCounter(story); return; }
    const chapters = normalizeChapters(story), paths = [];
    const lineage = (index, version) => {
      const result = [], seen = new Set();
      while (index >= 0 && version && !seen.has(version.id)) {
        seen.add(version.id); result.unshift({ chapterId: chapters[index].id, versionId: version.id });
        if (!index) break;
        let origin = version;
        const localSeen = new Set();
        while (origin.sourceVersionId && !localSeen.has(origin.id)) {
          localSeen.add(origin.id);
          const earlier = chapters[index].versions.find(v => v.id === origin.sourceVersionId);
          if (!earlier) break;
          origin = earlier;
        }
        const previous = chapters[index - 1];
        const prior = previous.versions.find(v => v.id === origin.sourceVersionId)
          || previous.versions.find(v => v.id === chapters[index].basedOnVersionId);
        if (!prior) result.uncertain = true;
        version = prior || previous.versions.find(v => v.id === previous.activeVersionId) || previous.versions[0];
        index--;
      }
      return result;
    };
    const last = chapters.length - 1;
    const original = lineage(last, chapters[last].versions.find(v => v.id === chapters[last].activeVersionId) || chapters[last].versions[0]);
    paths.push({ id: 'original', name: 'Original', entries: [...original], uncertain: !!original.uncertain });
    chapters.forEach((chapter, index) => chapter.versions.forEach(version => {
      if (paths.some(path => path.entries.some(entry => entry.versionId === version.id))) return;
      const entries = lineage(index, version);
      paths.push({ id: `legacy-path-${version.id}`, name: `Alternate ${paths.length}`, forkChapter: index + 1, entries: [...entries], uncertain: !!entries.uncertain });
    }));
    story.paths = paths; story.activePathId = paths[0].id; initializePathCounter(story);
  }
  function initializePathCounter(story) {
    const maximum = Math.max(0, ...(story.paths || []).map(path => Number(/^Alternate (\d+)$/.exec(path.name)?.[1]) || 0));
    story.nextAlternateNumber = Math.max(story.nextAlternateNumber || 1, maximum + 1);
  }
  function selectedPath(story = readerStory()) { ensureStoryPaths(story); return story.paths.find(path => path.id === story.activePathId) || story.paths[0]; }
  function pathChapters(story = readerStory()) {
    return selectedPath(story).entries.map(entry => normalizeChapters(story).find(chapter => chapter.id === entry.chapterId));
  }
  function activeChapter(story = readerStory()) { return pathChapters(story)[state.readerChapter] || pathChapters(story)[0]; }
  function activeVersion(chapter = activeChapter(), story = readerStory()) {
    const entry = selectedPath(story).entries.find(item => item.chapterId === chapter.id);
    return chapter.versions.find(version => version.id === entry?.versionId) || chapter.versions.find(version => version.id === chapter.activeVersionId) || chapter.versions[0];
  }

  return {normalizeChapters, ensureStoryPaths, initializePathCounter, pruneStoryContent: story => pruneStoryContent(story, normalizeChapters), selectedPath, pathChapters, activeChapter, activeVersion};
}

// Display names for story paths ("storylines"), derived from saved structure so legacy
// stories read the same way (`Main story`, `Storyline 2`, `Storyline 3`, ...).
// Saved `path.name` values stay unchanged for compatibility.
export function pathLabel(story, path) {
  if (!path) return '';
  const paths = story?.paths || [];
  if (!path.forkChapter && (paths.find(item => !item.forkChapter)?.id === path.id || (!paths.length && path.name === 'Original'))) {
    return t('Main story');
  }
  const alternate = /^Alternate (\d+)$/.exec(path.name || '');
  if (alternate) return t('Storyline {n}', { n: Number(alternate[1]) + 1 });
  const index = paths.findIndex(item => item.id === path.id);
  if (path.name && path.name !== 'Original') return path.name;
  return index > 0 ? t('Storyline {n}', { n: index + 1 }) : t('Storyline');
}

export function continuePrefixEntries(target) {
  return Array.isArray(target?.baseEntries) ? target.baseEntries : (target?.entries || []);
}

export function continueChapterNumber(op) {
  return continuePrefixEntries(op?.target).length + 1;
}

export function continueResultPathId(op) {
  return op?.target?.continueMode === 'branch' ? `path-${op.id}` : op?.target?.pathId;
}

// Chapter brief (Reader → goal and prompt chips). Chapters had a learning goal of their own only from prompt
// 2026-12-12.1 until 2026-12-13.16 (PED-007); a version without `goal` uses the story's. The direction is the version's prompt; a first chapter
// without one shows the story idea it was created from.
export function chapterGoal(story, version) {
  return typeof version?.goal === 'string' ? version.goal.trim() : String(story?.goal || '').trim();
}
// What Rewrite starts from: the direction the chip shows (the chapter's request, or for the first chapter, given its
// index, the story idea it was created from) and, from an older chapter, its goal, so the box holds what the sheet shows.
export function chapterRequest(story, version, index) {
  return [chapterDirection(story, version, index).text, chapterGoal(story, version)].filter(Boolean).join('\n');
}
// A first chapter's Rewrite box starts with the story idea, which every request already carries as `topic`. When the
// box still starts with it unchanged it is left out of the chapter request, so it is sent and saved once; any edit to it stays.
export function withoutStoryIdea(story, prompt) {
  const idea = String(story?.topic || '').trim(), text = String(prompt || '').trim();
  if (!idea || (text !== idea && !text.startsWith(`${idea}\n`))) return text;
  return text.slice(idea.length).trim();
}
export function chapterDirection(story, version, index) {
  const prompt = String(version?.prompt || '').trim();
  if (prompt) return { kind: 'prompt', text: prompt };
  const idea = index === 0 ? String(story?.topic || '').trim() : '';
  return idea ? { kind: 'idea', text: idea } : { kind: 'none', text: '' };
}
