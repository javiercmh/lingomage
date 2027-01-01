const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict');
const c = {...require('../js/generation/story-generation.js'),...require('../js/reader/reader-text.js')};
const valid = JSON.stringify({ vocabulary: [{word:'Markt',meaning:'market'}], grammar: [], guidance: 'Clear context.' });
assert.equal(c.decodePlan(valid).vocabulary.length, 1);
assert.throws(()=>c.decodePlan(valid,'ru'),/script/);
assert.throws(()=>c.decodePlan(valid,'ja'),/script/);
assert.equal(c.decodePlan(JSON.stringify({vocabulary:[],grammar:[],guidance:''})).grammar.length,0);
assert.throws(() => c.decodePlan('{}'));
assert.throws(() => c.decodePlan(JSON.stringify({vocabulary:Array(6).fill({word:'a',meaning:'a'}),grammar:[],guidance:''})));
assert.throws(() => c.decodePlan(JSON.stringify({vocabulary:[],grammar:Array(3).fill({focus:'a',explanation:'a'}),guidance:''})));
const story={title:'A market',story:'A Markt. '+'word '.repeat(300),glossary:[{word:'Markt',meaning:'market',forms:['Markt']}]};
// Equivalent script/form checks exercise the validator used by the live pipeline.
const {validateStory}=require('../js/generation/learning-validation.js');
validateStory(story,'de');
assert.throws(()=>validateStory({...story,story:'Marktplatz.'},'de'));
assert.deepEqual(validateStory({...story,glossary:[{word:'Markt',meaning:'market',forms:['missing']}]},'de').glossary[0].forms,['Markt'], 'production repairs unattested forms from an attested headword');
for (const text of ['Latin','市場','αβγ']) assert.throws(()=>validateStory({title:'рынок',story:text,glossary:[{word:'рынок',meaning:'market',forms:['рынок']}]},'ru'));
validateStory({title:'рынок',story:'ры́нок',glossary:[{word:'ры́нок',meaning:'market',forms:['ры́нок']}]},'ru');
assert.throws(()=>validateStory({...story,story:'_Markt_'},'de'));
assert.throws(()=>c.decodePlan(JSON.stringify({vocabulary:[{word:'市場',meaning:'market'}],grammar:[],guidance:''}),'ru'),/script/);
assert.throws(()=>c.decodePlan(JSON.stringify({vocabulary:[{word:'αβγ',meaning:'letters'}],grammar:[],guidance:''}),'ja'),/script/);
const notes=['Brot','Markt','Fluss'].map(word=>({word,meaning:'fixture note',forms:[word]}));
const shortText='Mia kauft Brot. Mia sieht den Markt. Mia geht zum Fluss. Brot liegt am Markt. Der Fluss ist sehr ruhig.';
const longText=shortText+' '+Array(10).fill('Sie geht weiter und sieht ihre Freundin dort.').join(' ');
const density=text=>{const matches=c.firstGlossaryMatches(text,notes);const tokens=[...text.matchAll(/\S+/g)];return {total:tokens.length,linked:tokens.filter(token=>matches.some(match=>token.index<match.end&&token.index+token[0].length>match.start)).length};};
assert.deepEqual(density(shortText),{total:20,linked:3});assert.deepEqual(density(longText),{total:100,linked:3});
console.log('PASS controlled underline density: same three glossary entries link 3/20 words (15%) versus 3/100 words (3%); only first occurrences are linked');
const defs=JSON.parse(fs.readFileSync('data/learning-profiles.json'));
for(const lang of ['de','en','es-CL','fr','ru']) assert.deepEqual(defs.standardizedLevels[lang].levels.map(x=>x.id),['A1','A2','B1','B2','C1','C2']);
assert.deepEqual(defs.standardizedLevels.ja.levels.map(x=>x.id),['N5','N4','N3','N2','N1','C2']);
(async()=>{
  const bridgeSource=fs.readFileSync('js/bridge.js','utf8');
  const bridgeContext={settingsChannel:null,AI:null,DEV:{mockAi:true},aiResults:new Map(),aiSessionSupport:async()=>true,setTimeout,aiCall:async(action,args)=>{assert.equal(action,'result');assert.equal(args.requestId,'persisted-id');return 'retained text';}};
  vm.createContext(bridgeContext);vm.runInContext(bridgeSource.slice(bridgeSource.indexOf('export const ai ='),bridgeSource.indexOf('// --- Preferences')).replace('export const ai =','globalThis.ai ='),bridgeContext);
  assert.equal(await bridgeContext.ai.wait('persisted-id'),'retained text');
  console.log('PASS standardized levels, bounded plans, production glossary/script validation and persisted request lookup; staged recovery covered by pipeline suites');
})().catch(error=>{console.error(error);process.exitCode=1;});
{
  const html = fs.readFileSync('index.html', 'utf8'), form = html.slice(html.indexOf('id="story-form"'), html.indexOf('</form>'));
  const order = ['id="create-language-chips"', 'id="create-levels"', 'id="story-ideas"', 'id="topic"', 'id="language-setup"', 'id="generate"'].map(part => form.indexOf(part));
  assert.ok(order.every((at, index) => at > (order[index - 1] ?? 0)), 'Create: language, level, ideas, story field, setup notice, Generate');
  const topicGroup = form.slice(form.indexOf('for="topic"'), form.indexOf('id="language-setup"'));
  assert.ok(topicGroup.includes('id="input-language-note"'), 'language-input note stays inside the story idea group');
  assert.ok(!html.includes('practice-input') && !html.includes('Topics to explore'), 'topics merged into the story idea field');
  assert.equal((html.match(/id="form-error"/g) || []).length, 1);
  assert.ok(!html.includes('Story length') && !/scope/i.test(html), 'one length for every chapter: nothing to choose in Create or Continue');
  console.log('PASS Create form: language, level and ideas before the story field, no length to choose, single story idea and topics field');
}
