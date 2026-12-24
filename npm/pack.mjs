// Turns the binaries in dist/bin/<platform>-<arch>/ into npm packages in dist/npm/, ready to publish.
import {execFileSync} from 'node:child_process';
import {chmodSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

const targets = ['darwin-arm64', 'darwin-x64', 'linux-arm64', 'linux-x64', 'win32-x64'];
const root = new URL('..', import.meta.url);
const path = relative => fileURLToPath(new URL(relative, root));
const main = JSON.parse(readFileSync(path('npm/fkill/package.json')));
const writePackage = (directory, contents) => writeFileSync(path(`${directory}/package.json`), JSON.stringify(contents, undefined, 2) + '\n');

const manifest = readFileSync(path('package.blood'), 'utf8');
assert.equal(manifest.match(/^ {4}version: "(.+)"$/m)?.[1], main.version, 'package.blood and npm/fkill/package.json disagree on the version');

rmSync(path('dist/npm'), {recursive: true, force: true});

for (const target of targets) {
	const [os, cpu] = target.split('-');
	const file = os === 'win32' ? 'fkill.exe' : 'fkill';
	const directory = `dist/npm/fkill-blood-${target}`;
	mkdirSync(path(directory), {recursive: true});
	cpSync(path(`dist/bin/${target}/${file}`), path(`${directory}/${file}`));
	cpSync(path('LICENSE'), path(`${directory}/LICENSE`));
	// CI artifacts lose the executable bit.
	chmodSync(path(`${directory}/${file}`), 0o755);

	if (target === `${process.platform}-${process.arch}`) {
		const version = execFileSync(path(`${directory}/${file}`), ['--version'], {encoding: 'utf8'}).trim();
		assert.equal(version, main.version, 'VERSION in src/main.blood and npm/fkill/package.json disagree');
	}

	writePackage(directory, {
		name: `${main.name}-${target}`,
		version: main.version,
		description: `The ${target} binary for ${main.name}`,
		license: main.license,
		repository: main.repository,
		os: [os],
		cpu: os === 'win32' ? ['x64', 'arm64'] : [cpu],
		files: [file],
		preferUnplugged: true,
	});
}

cpSync(path('npm/fkill'), path('dist/npm/fkill-blood'), {recursive: true});
cpSync(path('README.md'), path('dist/npm/fkill-blood/README.md'));
cpSync(path('LICENSE'), path('dist/npm/fkill-blood/LICENSE'));
writePackage('dist/npm/fkill-blood', {
	...main,
	optionalDependencies: Object.fromEntries(targets.map(target => [`${main.name}-${target}`, main.version])),
});
