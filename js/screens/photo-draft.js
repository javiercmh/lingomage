// Photos whose reading found no connection, kept until they are read or discarded, so an import survives closing the
// app. The only case in which a chosen photo is written to the workspace. Each photo has its own file: twelve of them
// in one could pass the host's limit for a single file.
import { deleteFile, readFile, writeFileAsync } from '../bridge.js';
import { PHOTO_MAX_COUNT } from './photo-import.js';

export const PHOTO_DRAFT_PATH = 'data/photo-draft.json';
export const photoDraftImagePath = index => `data/photo-draft-${index}.txt`;
const valid = value => value?.version === 1 && Array.isArray(value.images) && value.images.length > 0
  && value.images.length <= PHOTO_MAX_COUNT && Array.isArray(value.texts) && value.texts.length === value.images.length
  && value.images.every(image => typeof image?.mimeType === 'string')
  && value.texts.every(text => text === null || typeof text === 'string');

export function createPhotoDraft({ read = readFile, write = writeFileAsync, remove = deleteFile } = {}) {
  // The index goes first, so an interrupted removal or save never leaves it pointing at the wrong photos.
  const clear = () => {
    for (const path of [PHOTO_DRAFT_PATH, ...Array.from({ length: PHOTO_MAX_COUNT }, (_, index) => photoDraftImagePath(index))]) {
      // Only what exists: the host logs deleting a missing file as an error.
      try { if (read(path)) remove(path); } catch { /* left for the next removal */ }
    }
  };
  return {
    // {images, results} as the import dialog holds them, or null. An unreadable draft is left as it is.
    load() {
      try {
        const value = JSON.parse(read(PHOTO_DRAFT_PATH));
        if (!valid(value)) return null;
        const images = value.images.map((image, index) => ({ ...image, data: read(photoDraftImagePath(index)) }));
        if (images.some(image => !image.data)) return null;
        return { images, text: '', saved: true, results: value.texts.map(text => text === null ? { status: 'waiting' } : { status: 'done', text }) };
      } catch { return null; }
    },
    async save({ images, results }) {
      const texts = results.map(result => result.status === 'done' ? result.text : null);
      clear();
      for (const [index, image] of images.entries()) {
        if (!await write(photoDraftImagePath(index), image.data)) return false;
      }
      return Boolean(await write(PHOTO_DRAFT_PATH, JSON.stringify({ version: 1, images: images.map(({ data, ...image }) => image), texts })));
    },
    clear
  };
}
