/* eslint-env mocha */
'use strict';

const assert = require('assert');
const {execFile} = require('child_process');
const fs = require('fs').promises;
const os = require('os');
const path = require('path');
const {promisify} = require('util');
const packageJson = require('../../package.json');

const exec = promisify(execFile);

describe('Packaged TypeScript 7 support', function () {
	this.timeout(120000);
	let tempDir;

	before(async () => {
		tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'madge-package-'));
		const {stdout} = await exec('npm', ['pack', '--json', '--pack-destination', tempDir], {
			cwd: path.join(__dirname, '..', '..'),
			encoding: 'utf8'
		});
		const packed = JSON.parse(stdout);

		await fs.rename(path.join(tempDir, packed[0].filename), path.join(tempDir, 'madge.tgz'));
	});

	after(async () => {
		await fs.rm(tempDir, {recursive: true, force: true});
	});

	it('analyzes a TypeScript 7 project after a clean install', async () => {
		const projectDir = path.join(tempDir, 'project');

		await fs.mkdir(path.join(projectDir, 'src', 'models'), {recursive: true});
		await fs.writeFile(path.join(projectDir, 'package.json'), JSON.stringify({
			private: true,
			dependencies: {
				madge: 'file:../madge.tgz',
				typescript: packageJson.peerDependencies.typescript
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
		await fs.copyFile(path.join(__dirname, 'runner.js'), path.join(projectDir, 'runner.js'));
		await exec('npm', ['install', '--no-audit', '--no-fund'], {cwd: projectDir});

		const {stdout: compilerVersion} = await exec(path.join(projectDir, 'node_modules', '.bin', 'tsc'), ['--version']);
		assert.match(compilerVersion, /^Version 7\./);

		const {stdout} = await exec(process.execPath, ['runner.js'], {cwd: projectDir, encoding: 'utf8'});
		assert.deepStrictEqual(JSON.parse(stdout), {
			'index.ts': ['models/user.ts'],
			'models/user.ts': []
		});
	});

	it('rejects older TypeScript versions', async () => {
		const projectDir = path.join(tempDir, 'legacy-project');

		await fs.mkdir(projectDir);
		await fs.writeFile(path.join(projectDir, 'package.json'), JSON.stringify({
			private: true,
			dependencies: {
				madge: 'file:../madge.tgz',
				typescript: packageJson.devDependencies.typescript
			}
		}));
		await assert.rejects(
			exec('npm', ['install', '--no-audit', '--no-fund'], {cwd: projectDir}),
			(error) => {
				assert.match(error.stderr, /ERESOLVE/u);
				assert.ok(error.stderr.includes(`peerOptional typescript@"${packageJson.peerDependencies.typescript}"`));

				return true;
			}
		);
	});
});
