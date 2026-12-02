// Offline worker smoke test (node, no deps).
// Builds the exact worker source parallel.js would spawn (libs inlined + onmessage wrapper),
// runs it in a VM with a fake `self`, and checks that the real p.map callback from svgnest.js
// returns an NFP for a part/bin pair -- i.e. no worker-only ReferenceErrors.
//
// run: node test/offline-worker.test.js

'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const root = path.join(__dirname, '..');

// pull the p.map callback text straight out of svgnest.js so we test the real code
function extractMapCallback() {
	const src = fs.readFileSync(path.join(root, 'svgnest.js'), 'utf8');
	const open = src.indexOf('p.map(function(pair){');
	assert(open >= 0, 'p.map(function(pair){ not found');

	// walk braces from the function's opening brace to its matching close
	const braceStart = src.indexOf('{', open);
	let depth = 0, end = -1;
	for (let i = braceStart; i < src.length; i++) {
		if (src[i] === '{') depth++;
		else if (src[i] === '}') {
			depth--;
			if (depth === 0) { end = i; break; }
		}
	}
	assert(end > braceStart, 'could not find the end of the p.map callback');

	const text = src.slice(open + 'p.map('.length, end + 1);
	assert(text.startsWith('function(pair){') && text.trim().endsWith('}'), 'bad callback bounds');
	return text;
}

function rect(x, y, w, h) {
	return [
		{ x: x, y: y }, { x: x + w, y: y },
		{ x: x + w, y: y + h }, { x: x, y: y + h }
	];
}

function loadWorkerSources() {
	// util/workerbundle.js holds each library source as a string
	const sandbox = { console: { log: function () { } } };
	sandbox.window = sandbox;
	vm.createContext(sandbox);
	vm.runInContext(fs.readFileSync(path.join(root, 'util', 'workerbundle.js'), 'utf8'), sandbox);
	return sandbox.WORKER_SOURCES;
}

function rect(x, y, w, h) {
	return [
		{ x: x, y: y }, { x: x + w, y: y },
		{ x: x + w, y: y + h }, { x: x, y: y + h }
	];
}

function runWorker(sources, env, pair) {
	const cb = extractMapCallback();
	const src = ['matrix.js', 'clipper.js', 'geometryutil.js', 'placementworker.js', 'json.js']
			.map(f => sources[f]).join('\n') +
		'\nself.onmessage = function(e){var global = {}; global.env = ' + JSON.stringify(env) +
		'; self.postMessage((' + cb + ')(e.data))}';

	let result = null;
	const sandbox = {
		console: { log: function () { } },
		navigator: { userAgent: 'node', appName: 'Netscape' }
	};
	sandbox.self = sandbox; // in a worker `self` is the global object
	sandbox.postMessage = function (d) { result = d; };
	vm.createContext(sandbox);
	vm.runInContext(src, sandbox);
	sandbox.self.onmessage({ data: pair });
	return result;
}

// ---------------------------------------------------------------- worker generation

const sources = loadWorkerSources();
['matrix.js', 'clipper.js', 'geometryutil.js', 'placementworker.js', 'json.js'].forEach(function (f) {
	assert(typeof sources[f] === 'string', 'workerbundle.js is missing ' + f);
	assert(sources[f].length > 100, f + ' source looks empty');
});

const bin = rect(0, 0, 200, 100);
const part = rect(0, 0, 50, 40);
const pair = { A: bin, B: part, key: { A: -1, B: 0, inside: false, Arotation: 0, Brotation: 0 } };
const env = { binPolygon: bin, searchEdges: false, useHoles: false };

const result = runWorker(sources, env, pair);

// the map callback returns {key, value} where value is the list of outer NFP polygons
assert(result && result.value, 'worker returned no NFP: ' + JSON.stringify(result).slice(0, 200));
const nfp = result.value;
assert(Array.isArray(nfp) && nfp.length > 0, 'expected a non-empty NFP array');
assert(Array.isArray(nfp[0]) && nfp[0].length >= 3, 'expected NFP[0] to be a polygon');

console.log('ok - blob-worker NFP generated: ' + nfp.length + ' polygon(s), first has ' + nfp[0].length + ' points');

// ------------------------------------------------- parallel.js inlining + sync path

const win = { console: { log: function () { } }, navigator: { userAgent: 'node', appName: 'Netscape' } };
win.window = win; // parallel.js treats root === window as "browser"
win.setTimeout = setTimeout;
vm.createContext(win);
vm.runInContext(fs.readFileSync(path.join(root, 'util', 'parallel.js'), 'utf8'), win);

const p = new win.Parallel([pair], { env: env, scriptSources: sources });
p.require('matrix.js');
p.require('geometryutil.js');
p.require('placementworker.js');
p.require('clipper.js');

assert(p._canInlineScripts() === true, 'expected the required scripts to be inlinable');

const workerSrc = p.getWorkerSource(function () { return 1; }, env, true);
assert(workerSrc.indexOf('importScripts') < 0, 'inlined source must not contain importScripts');
assert(workerSrc.indexOf('noFitPolygon: function') >= 0, 'inlined source is missing geometryutil.js');

// a missing source must disable inlining (falls back to the old importScripts path)
const p2 = new win.Parallel([pair], { env: env, scriptSources: { 'matrix.js': 'x' } });
p2.require('matrix.js');
p2.require('nope.js');
assert(p2._canInlineScripts() === false, 'incomplete scriptSources must not be inlined');

// synchronous fallback: the callback sees global.env even without a worker.
// the callback must live inside the vm so that its `global` lookup hits window.global
vm.runInContext('syncCallback = function(v){ return (global && global.env && global.env.searchEdges === false) ? "ran" : "bad"; };', win);

const sync = new win.Parallel([pair], { env: env, scriptSources: sources });
let syncResult = null;
sync.map(win.syncCallback).then(function (r) { syncResult = r; });

setTimeout(function () {
	assert(syncResult && syncResult[0] === 'ran', 'synchronous fallback did not run the callback');
	assert(win.global === undefined, 'global.env must be cleaned up after a synchronous run');
	console.log('ok - parallel.js inlines required scripts and runs synchronously without workers');

	// file:// spawn path: one self-contained blob worker, no eval.js round trip
	const fileWin = {
		console: { log: function () { } },
		navigator: { userAgent: 'node', appName: 'Netscape' },
		URL: { createObjectURL: function () { return 'blob:fake'; } }
	};
	fileWin.window = fileWin;
	fileWin.__blobs = [];
	fileWin.Blob = function (parts) { this.parts = parts; fileWin.__blobs.push(this); };
	// simulates a file:// page: the browser refuses any worker script that is not a blob URL
	fileWin.Worker = function (src) {
		if (String(src).indexOf('blob:') !== 0) {
			throw new Error('SecurityError: Failed to construct \'Worker\': cannot be accessed from origin \'null\'');
		}
		this.src = src;
		this.posted = [];
		this.postMessage = function (m) { this.posted.push(m); };
		this.terminate = function () { };
	};
	vm.createContext(fileWin);
	vm.runInContext(fs.readFileSync(path.join(root, 'util', 'parallel.js'), 'utf8'), fileWin);

	const fp = new fileWin.Parallel([pair], { env: env, scriptSources: sources });
	fp.require('matrix.js');
	fp.require('geometryutil.js');
	fp.require('placementworker.js');
	fp.require('clipper.js');

	const wrk = fp._spawnWorker(win.syncCallback, env);
	assert(wrk instanceof fileWin.Worker, 'expected a worker to be spawned');
	assert(wrk.posted.length === 0, 'the inlined worker must not postMessage its source to eval.js');
	assert(fileWin.__blobs.length === 1, 'expected exactly one blob worker to be created');

	const workerSrc = fileWin.__blobs[0].parts[0];
	assert(workerSrc.indexOf('importScripts') < 0, 'worker source must not use importScripts');
	assert(workerSrc.indexOf('self.onmessage') >= 0, 'worker source must install its own onmessage');
	assert(workerSrc.indexOf('noFitPolygon: function') >= 0, 'worker source is missing geometryutil.js');
	assert(workerSrc.length > 50000, 'worker source looks too small to contain the inlined libraries');
	console.log('ok - file:// spawn path falls back to a self-contained blob worker');

	// http(s) path must stay as it was: eval.js worker + importScripts
	const httpWin = {
		console: { log: function () { } },
		navigator: { userAgent: 'node', appName: 'Netscape' },
		Blob: function (parts) { this.parts = parts; },
		URL: { createObjectURL: function () { return 'blob:fake'; } }
	};
	httpWin.window = httpWin;
	httpWin.__blobs = [];
	httpWin.Blob = function (parts) { this.parts = parts; httpWin.__blobs.push(this); };
	httpWin.Worker = function (src) {
		this.src = src;
		this.posted = [];
		this.postMessage = function (m) { this.posted.push(m); };
		this.terminate = function () { };
	};
	vm.createContext(httpWin);
	vm.runInContext(fs.readFileSync(path.join(root, 'util', 'parallel.js'), 'utf8'), httpWin);

	const hp = new httpWin.Parallel([pair], { env: env, scriptSources: sources, evalPath: 'util/eval.js' });
	hp.require('matrix.js');
	hp.require('clipper.js');
	const hwrk = hp._spawnWorker(win.syncCallback, env);
	assert(hwrk.src === 'util/eval.js', 'http path must keep using eval.js, got ' + hwrk.src);
	assert(hwrk.posted.length === 1, 'http path must postMessage the worker source');
	assert(hwrk.posted[0].indexOf('importScripts("matrix.js","clipper.js")') >= 0, 'http path must importScripts');
	assert(httpWin.__blobs.length === 0, 'http path must not build an inlined blob');
	console.log('ok - http path unchanged (eval.js + importScripts)');
	console.log('all offline checks passed');
}, 50);
