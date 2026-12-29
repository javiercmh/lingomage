import assert from 'node:assert/strict';
import {withoutCopies, withNames, textKey} from '../scripts/word-levels/levelled-texts.mjs';
import {namesIn} from '../scripts/word-levels/names.mjs';

const words = (from, count) => Array.from({length: count}, (_, i) => `word${from + i}`).join(' ');
const text = (id, rank, content, language = 'en') => ({id, rank, language, text: content}), kept = texts => withoutCopies(texts).map(item => item.id).join(' ');

assert.equal(kept([text('a', 1, words(0, 60)), text('b', 1, words(100, 60))]), 'a b', 'different texts stay');
assert.equal(kept([text('a', 1, words(0, 60)), text('b', 1, `A new title. ${words(0, 55)}, the end!`)]), 'a', 'of copies with one level the first stays');
assert.equal(kept([text('a', 1, words(0, 60)), text('b', 2, words(0, 60)), text('c', 2, words(200, 60))]), 'c', 'copies with two levels both go');
assert.equal(kept([text('a', 1, words(0, 200)), text('b', 1, words(20, 40))]), 'a', 'an excerpt is a copy');
assert.equal(kept([text('a', 1, words(0, 60)), text('b', 1, `${words(0, 20)} ${words(300, 40)}`)]), 'a b', 'a shared passage under half is no copy');
assert.equal(kept([text('a', 1, words(0, 60)), text('b', 1, words(0, 60), 'de')]), 'a b', 'languages are kept apart');
const tale = '昔々あるところにおじいさんとおばあさんが住んでいました。';
assert.equal(kept([text('a', 0, tale, 'ja'), text('b', 0, `題 ${tale}`, 'ja')]), 'a', 'Japanese is compared by characters');

// Names in published texts: a given name or a place is enough, a family name needs the tagger, a graded word is none.
const lists = {given: new Set(['Pedro', 'Анна']), family: new Set(['Weber', 'Holzapfel']), place: new Set(['Bremen', 'Essen'])}, graded = word => ['Essen', 'Haus', '駅'].includes(word);
assert.deepEqual(namesIn('Pedro fue donde Juan.', 'es', {tagged: [], lists, graded}), ['Pedro'], 'a name that only opens a sentence');
assert.deepEqual(namesIn('Webers Haus in Bremen: Essen, ein Holzapfel, Pedros Karton.', 'de', {tagged: ['Webers', 'Karton'], lists, graded}), ['Webers', 'Bremen', 'Pedros']);
assert.deepEqual(namesIn('Вот билет Анны.', 'ru', {tagged: [], lists, graded}), ['Анны']);
assert.deepEqual(namesIn('山田さんは駅にいます。', 'ja', {tagged: ['山田', '駅', 'あ'], graded}), ['山田']);
const item = {language: 'ru', text: 'Вот Анна.', names: ['Анна']};
assert.deepEqual(withNames([item], {[textKey(item)]: ['Анна', 'Омск']})[0].names, ['Анна', 'Омск']);
assert.throws(() => withNames([item], {}), /names\.mjs/);
console.log('PASS levelled texts: copies and names');
