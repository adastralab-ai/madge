'use strict';

const assert = require('assert');
const {createRequire} = require('module');
const madge = require('madge');
const typescript = require('typescript');

const madgeRequire = createRequire(require.resolve('madge'));

assert.match(typescript.version, /^7\./);
assert.match(madgeRequire('./typescript').version, /^6\./);

madge('src/index.ts', {
	fileExtensions: ['ts'],
	tsConfig: 'tsconfig.json'
}).then((graph) => process.stdout.write(JSON.stringify(graph.obj())));
