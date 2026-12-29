import assert from 'node:assert/strict';
import {withoutCopies} from '../scripts/word-levels/levelled-texts.mjs';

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
