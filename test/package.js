/* eslint-env mocha */
'use strict';

const assert = require('assert');
const {execFile} = require('child_process');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const {promisify} = require('util');

const exec = promisify(execFile);

describe('Packaged TypeScript 7 support', function () {
	this.timeout(60000);

	it('analyzes a TypeScript 7 project and rejects older compilers', async () => {
		const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'madge-package-'));
		const projectDir = path.join(tempDir, 'project');
		const legacyProjectDir = path.join(tempDir, 'legacy-project');

		try {
			await fs.mkdir(path.join(projectDir, 'src', 'models'), {recursive: true});
			await fs.writeFile(path.join(projectDir, 'package.json'), JSON.stringify({
				private: true,
				dependencies: {
					madge: 'file:../madge.tgz',
					typescript: '^7.0.0'
				}
			}));
			await fs.writeFile(path.join(projectDir, 'tsconfig.json'), JSON.stringify({
				compilerOptions: {
					baseUrl: '.',
					paths: {
						'@models/*': ['src/models/*']
					}
				}
			}));
			await fs.writeFile(path.join(projectDir, 'src', 'index.ts'), 'import {User} from \'@models/user\';\nexport const user = new User();\n');
			await fs.writeFile(path.join(projectDir, 'src', 'models', 'user.ts'), 'export class User {}\n');

			const {stdout: packOutput} = await exec('npm', ['pack', '--json', '--pack-destination', tempDir], {
				cwd: path.join(__dirname, '..'),
				encoding: 'utf8'
			});
			const packed = JSON.parse(packOutput);
			await fs.rename(path.join(tempDir, packed[0].filename), path.join(tempDir, 'madge.tgz'));
			await exec('npm', ['install', '--no-audit', '--no-fund'], {cwd: projectDir});
			const {stdout: compilerVersion} = await exec(path.join(projectDir, 'node_modules', '.bin', 'tsc'), ['--version']);
			assert.match(compilerVersion, /^Version 7\./);

			const {stdout} = await exec(process.execPath, ['-e', `
				const assert = require('assert');
				const madge = require('madge');
				const typescript = require('typescript');
				const {createRequire} = require('module');
				const madgeRequire = createRequire(require.resolve('madge'));
				assert.match(typescript.version, /^7\\./);
				assert.match(madgeRequire('typescript-legacy').version, /^6\\./);
				madge('src/index.ts', {
					fileExtensions: ['ts'],
					tsConfig: 'tsconfig.json'
				}).then((graph) => console.log(JSON.stringify(graph.obj())));
			`], {cwd: projectDir, encoding: 'utf8'});
			const result = JSON.parse(stdout);

			assert.deepStrictEqual(result, {
				'index.ts': ['models/user.ts'],
				'models/user.ts': []
			});

			await fs.mkdir(legacyProjectDir);
			await fs.writeFile(path.join(legacyProjectDir, 'package.json'), JSON.stringify({
				private: true,
				dependencies: {
					madge: 'file:../madge.tgz',
					typescript: '^6.0.3'
				}
			}));
			await assert.rejects(
				exec('npm', ['install', '--no-audit', '--no-fund'], {cwd: legacyProjectDir}),
				/ERESOLVE/u
			);
		} finally {
			await fs.rm(tempDir, {recursive: true, force: true});
		}
	});
});
