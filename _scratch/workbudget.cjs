// Replace the lab's wall-clock stop with a fixed work budget so the seeded GA gives
// byte-identical output. svgnest.js's GA is an uncapped setInterval loop (svgnest.js:233)
// with no generation cap; a time-based cut lands on a load-dependent step count.
const fs = require('fs');
const lab = 'd:/source_code/plushify/sdd-workspace/nesting-lab';
const file = lab + '/main.mjs';
const raw = fs.readFileSync(file, 'utf8');
const eol = raw.includes('\r\n') ? '\r\n' : '\n';
const lines = raw.split(/\r?\n/);

const idx = (re) => {
  const at = lines.findIndex((l) => re.test(l));
  if (at < 0) throw new Error('anchor not found: ' + re);
  return at;
};
const has = (s) => lines.some((l) => l.includes(s));

// 1. Step counter + count every individual (before the no-arg early return).
if (!has('let steps = 0;')) {
  const at = idx(/let settled = false, best = null, error = null;/);
  lines.splice(at + 1, 0,
    '    // Step counter: displayCallback fires exactly once per launchWorkers call',
    '    // (svgnest.js:579 on improvement, :582 otherwise) == one individual evaluated.',
    '    let steps = 0;');
}
if (!has('steps++;')) {
  const at = idx(/if \(!Array\.isArray\(placementSvgs\)\) return;/);
  lines.splice(at, 0,
    '        // Count BEFORE the no-arg early return: a non-improving generation is still one',
    '        // evaluated individual, and skipping it would make the count load-dependent.',
    '        steps++;');
}

// 2. Stop on the fixed step budget, never on wall-clock. Replace the anchor line plus the
//    comment lines above it.
if (!has('steps >= maxSteps')) {
  const at = idx(/if \(best !== null && performance\.now\(\) - t0 >= budgetMs\) finish\(\);/);
  const comments = [];
  for (let i = at - 1; i >= 0 && /^\s*\/\//.test(lines[i]); i--) comments.unshift(lines[i]);
  const start = at - comments.length;
  lines.splice(start, at - start + 1,
    '        // Stop on a FIXED work budget, never on wall-clock: the GA is an uncapped',
    '        // setInterval loop (svgnest.js:233), so a time-based cut lands on a load-dependent',
    '        // step count and the seeded result differs between runs. `best !== null` still',
    '        // guards the first placement, which needs tens of seconds (cold NFP cache) \u2014 that',
    '        // is real work, and it must finish before any budget can apply.',
    '        if (best !== null && steps >= maxSteps) finish();');
}

// 3. Hard cap becomes a safety net only.
{
  const at = idx(/\}, 180000\);/);
  lines.splice(at, 1,
    '    }, 600000); // SAFETY NET ONLY: cold NFP cache can need minutes for the first placement.',
    '    // Normal termination is the step budget; this only stops a wedged worker hanging the page.');
}

// 4-6. Rename parameter, relabel input, update call site, fix the stale header claim.
const replaceLine = (re, to) => { const at = idx(re); lines.splice(at, 1, to); };
replaceLine(/function nestInto\(bolt, yards, budgetMs, seed\) \{/, 'function nestInto(bolt, yards, maxSteps, seed) {');
replaceLine(/const budgetInput = document\.getElementById\('budget'\);/, "const stepsInput = document.getElementById('steps');");
replaceLine(/const budget = Math\.max\(200, Number\(budgetInput\.value\) \|\| 5000\);/, '  const maxSteps = Math.max(10, Math.round(Number(stepsInput.value) || 60));');
replaceLine(/await nestInto\(bolt, yards, budget, seed \+ yards\);/, '    const r = await nestInto(bolt, yards, maxSteps, seed + yards);');
{
  const at = idx(/prng\.mjs\. Same fixture/);
  lines.splice(at - 2, 3,
    '// Determinism: SVGnest\u2019s GA (order + rotation mutations, weighted selection) is the only',
    '// Math.random consumer and it runs on the main thread, so installSeed() is enough \u2014 see',
    '// prng.mjs. That makes each *step* reproducible but not the *stopping point*: the GA is an',
    '// uncapped setInterval loop (svgnest.js:233), so runs are cut on a fixed step count',
    '// (`steps`, below), never on elapsed time. Same fixture + bolt + seed + steps \u21d2 identical layout.');
}

const out = lines.join(eol);
for (const need of ['let steps = 0;', 'steps++;', 'steps >= maxSteps', 'maxSteps, seed)', 'stepsInput', 'const maxSteps = Math.max(10']) {
  if (!out.includes(need)) throw new Error('missing after patch: ' + need);
}
for (const gone of ['budgetMs', 'budgetInput', 'const budget = Math.max', 'performance.now() - t0 >= budgetMs', '180000']) {
  if (out.includes(gone)) throw new Error('left over: ' + gone);
}
fs.writeFileSync(file, out);
console.log('main.mjs patched (eol=' + (eol === '\r\n' ? 'CRLF' : 'LF') + ')');

const htmlPath = lab + '/index.html';
const html = fs.readFileSync(htmlPath, 'utf8');
const oldInput = '<label for="budget">budget per yard (ms) <input id="budget" name="budget" type="number" value="5000" min="200" step="100" /></label>';
const newInput = '<label for="steps">GA individuals per yard <input id="steps" name="steps" type="number" value="60" min="10" step="10" /></label>';
if (!html.includes(oldInput)) throw new Error('budget input not found in index.html');
fs.writeFileSync(htmlPath, html.replace(oldInput, newInput));
console.log('index.html relabelled: budget per yard (ms) -> GA individuals per yard (60)');
