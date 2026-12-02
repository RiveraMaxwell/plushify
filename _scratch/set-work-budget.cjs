// Replace the lab's wall-clock stop with a fixed work budget so the seeded GA gives
// byte-identical output. svgnest.js's GA is an uncapped setInterval loop (svgnest.js:233)
// with no generation cap; a time-based cut lands on a load-dependent step count.
const fs = require('fs');
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const raw = fs.readFileSync(lab + '/main.mjs', 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
let src = raw;

if (!src.includes('let steps = 0;')) {
  src = src.replace('    let settled = false, best = null, error = null;',
    '    let settled = false, best = null, error = null;\n' +
    '    // Step counter: displayCallback fires exactly once per launchWorkers call\n' +
    '    // (svgnest.js:579 on improvement, :582 otherwise) == one individual evaluated.\n' +
    '    let steps = 0;');
}
if (!src.includes('steps++;')) {
  src = src.replace('        if (!Array.isArray(placementSvgs)) return;',
    '        // Count BEFORE the no-arg early return: a non-improving generation is still one\n' +
    '        // evaluated individual, and skipping it would make the count load-dependent.\n' +
    '        steps++;\n' +
    '        if (!Array.isArray(placementSvgs)) return;');
}
const oldStop = [
  '        // Progress ticks ~10×/s. Stop once the budget elapsed AND at least one',
  "        // placement has been produced (so a slow first evaluation isn't cut off).",
  '        if (best !== null && performance.now() - t0 >= budgetMs) finish();',
].join('\n');
const newStop = [
  '        // Stop on a FIXED work budget, never on wall-clock: the GA is an uncapped',
  '        // setInterval loop (svgnest.js:233), so a time-based cut lands on a load-dependent',
  '        // step count and the seeded result differs between runs. `best !== null` still',
  "        // guards the first placement, which needs tens of seconds (cold NFP cache) — that",
  '        // is real work, and it must finish before any budget can apply.',
  '        if (best !== null && steps >= maxSteps) finish();',
].join('\n');
if (!src.includes('steps >= maxSteps')) {
  if (!src.includes(oldStop)) throw new Error('progress stop block not found');
  src = src.replace(oldStop, newStop);
}
src = src.replace(
  '    }, 180000); // first-placement allowance: cold NFP cache + complex contours may need minutes; actual termination driven by budget (§6.4)',
  '    }, 600000); // SAFETY NET ONLY: cold NFP cache can need minutes for the first placement.\n' +
  '    // Normal termination is the step budget; this only stops a wedged worker hanging the page.');
src = src.replace('function nestInto(bolt, yards, budgetMs, seed) {', 'function nestInto(bolt, yards, maxSteps, seed) {');
src = src.replace("const budgetInput = document.getElementById('budget');", "const stepsInput = document.getElementById('steps');");
src = src.replace('  const budget = Math.max(200, Number(budgetInput.value) || 5000);', '  const maxSteps = Math.max(10, Math.round(Number(stepsInput.value) || 60));');
src = src.replace('await nestInto(bolt, yards, budget, seed + yards)', 'await nestInto(bolt, yards, maxSteps, seed + yards)');
src = src.replace(
  '// Determinism: SVGnest\u2019s GA (order + rotation mutations, weighted selection) is the only\n' +
  '// Math.random consumer and it runs on the main thread, so installSeed() is enough \u2014 see\n' +
  '// prng.mjs. Same fixture + bolt + seed \u21d2 identical layout.',
  '// Determinism: SVGnest\u2019s GA (order + rotation mutations, weighted selection) is the only\n' +
  '// Math.random consumer and it runs on the main thread, so installSeed() is enough \u2014 see\n' +
  '// prng.mjs. That makes each *step* reproducible but not the *stopping point*: the GA is an\n' +
  '// uncapped setInterval loop (svgnest.js:233), so runs are cut on a fixed step count\n' +
  '// (`steps`, below), never on elapsed time. Same fixture + bolt + seed + steps \u21d2 identical layout.');

if (src === raw) throw new Error('no changes applied');
for (const need of ['let steps = 0;', 'steps++;', 'steps >= maxSteps', 'maxSteps, seed)', 'stepsInput', 'const maxSteps = Math.max(10']) {
  if (!src.includes(need)) throw new Error('missing after patch: ' + need);
}
for (const gone of ['budgetMs', 'budgetInput', 'const budget = Math.max', 'performance.now() - t0 >= budgetMs']) {
  if (src.includes(gone)) throw new Error('left over: ' + gone);
}
fs.writeFileSync(lab + '/main.mjs', src);
console.log('main.mjs patched (eol=' + (eol === '\r\n' ? 'CRLF' : 'LF') + ')');

const htmlPath = lab + '/index.html';
const html = fs.readFileSync(htmlPath, 'utf8');
const oldInput = '<label for="budget">budget per yard (ms) <input id="budget" name="budget" type="number" value="5000" min="200" step="100" /></label>';
const newInput = '<label for="steps">GA individuals per yard <input id="steps" name="steps" type="number" value="60" min="10" step="10" /></label>';
if (!html.includes(oldInput)) throw new Error('budget input not found in index.html');
fs.writeFileSync(htmlPath, html.replace(oldInput, newInput));
console.log('index.html relabelled: budget per yard (ms) -> GA individuals per yard (60)');
