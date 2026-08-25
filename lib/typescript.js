'use strict';

const {createRequire} = require('module');

// TypeScript 7 has no JavaScript API, so load the compiler API bundled with the dependency analyzer.
module.exports = createRequire(require.resolve('dependency-tree'))('typescript');
