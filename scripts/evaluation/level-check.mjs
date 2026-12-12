// The app's level check for development scripts, reading the same packaged lists from the repository.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLevelAnalysis} from '../../js/generation/level-analysis.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const levelCheck = createLevelAnalysis({readFile: name => fs.readFileSync(path.join(ROOT, name), 'utf8')});
