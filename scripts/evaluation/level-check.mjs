// The app's level check and grammar topics for development scripts, reading the same packaged lists from the repository.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLevelAnalysis} from '../../js/generation/level-analysis.js';
import {createGrammarTopics} from '../../js/generation/grammar-topics.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readFile = name => fs.readFileSync(path.join(ROOT, name), 'utf8');
export const levelCheck = createLevelAnalysis({readFile});
export const grammarTopics = createGrammarTopics({readFile});
