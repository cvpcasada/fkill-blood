// Runs a built fkill against real processes: FKILL=path/to/fkill node --test --test-timeout=20000 test/smoke.test.mjs
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import process from 'node:process';
import assert from 'node:assert/strict';
import {after, test} from 'node:test';

const isWindows = process.platform === 'win32';
const binary = path.resolve(process.env.FKILL);
const directory = mkdtempSync(path.join(tmpdir(), 'fkill-'));
const started = [];

after(() => {
	for (const child of started) {
		child.kill('SIGKILL');
	}

	rmSync(directory, {recursive: true, force: true, maxRetries: 10});
});

const fkill = (...arguments_) => {
	const {status, stderr} = spawnSync(binary, arguments_, {encoding: 'utf8', timeout: 20_000});
	return {status, stderr};
};

// Starts Node.js running `code`, and waits for it to print something.
const start = async (code, executable = process.execPath) => {
	const child = spawn(executable, ['-e', code], {stdio: ['ignore', 'pipe', 'inherit']});
	started.push(child);
	child.exited = once(child, 'exit');
	const [output] = await Promise.race([
		once(child.stdout, 'data'),
		child.exited.then(([code]) => { throw new Error(`${executable} exited with ${code} before it was ready`); }),
	]);
	child.output = String(output).trim();
	return child;
};

const idle = 'setInterval(() => {}, 1000); console.log("ready");';
const listen = 'require("node:http").createServer().listen(0, function () { console.log(this.address().port); });';
// Node.js has no window, so on Windows only force can end it.
const force = isWindows ? ['--force'] : [];

test('kills by PID', async () => {
	const child = await start(idle);
	assert.deepEqual(fkill(...force, String(child.pid)), {status: 0, stderr: ''});
	await child.exited;
	assert.deepEqual(fkill(String(child.pid)), {status: 1, stderr: `Killing process ${child.pid} failed: Process doesn't exist\n`});
});

test('kills by port, for TCP and UDP', async () => {
	const tcp = await start(listen);
	const udp = await start('const s = require("node:dgram").createSocket("udp4"); s.bind(0, () => console.log(s.address().port));');
	assert.deepEqual(fkill(...force, `:${tcp.output}`, `:${udp.output}`), {status: 0, stderr: ''});
	await Promise.all([tcp.exited, udp.exited]);
	assert.deepEqual(fkill(`:${tcp.output}`), {status: 1, stderr: `Could not find a process that uses port \`${tcp.output}\`\n`});
});

test('kills by a name longer than the kernel keeps, in any case, without its extension', async () => {
	const executable = path.join(directory, 'bin', `Fkill-Test-With-A-Long-Name${isWindows ? '.exe' : ''}`);
	mkdirSync(path.dirname(executable));
	if (!isWindows) {
		// Homebrew's Node.js loads its other half from here.
		symlinkSync(path.join(path.dirname(process.execPath), '../lib'), path.join(directory, 'lib'));
	}

	copyFileSync(process.execPath, executable);
	const [first, second] = await Promise.all([start(idle, executable), start(idle, executable)]);
	assert.equal(fkill('--case-sensitive', 'fkill-test-with-a-long-name').status, 1);
	assert.deepEqual(fkill(...force, 'fkill-test-with-a-long-name'), {status: 0, stderr: ''});
	await Promise.all([first.exited, second.exited]);
});

test('forces what outlives --force-after-timeout', async () => {
	const child = await start(`process.on("SIGTERM", () => {}); ${idle}`);
	assert.deepEqual(fkill('-t', '0.3', String(child.pid)), {status: 0, stderr: ''});
	await child.exited;
});

test('suggests force for a process with no window', {skip: !isWindows}, async () => {
	const child = await start(idle);
	assert.deepEqual(fkill(String(child.pid)), {status: 1, stderr: `Error killing process. Try \`fkill --force ${child.pid}\`\n`});
	assert.equal(child.exitCode, null);
});

test('kills the whole tree on Windows', {skip: !isWindows}, async () => {
	const parent = await start(`const c = require("node:child_process").spawn(process.execPath, ["-e", "setInterval(() => {}, 1000)"], {stdio: "ignore"}); setInterval(() => {}, 1000); console.log(c.pid);`);
	assert.equal(fkill('--force', String(parent.pid)).status, 0);
	await parent.exited;
	assert.equal(fkill('--force', parent.output).status, 1);
});

test('--silent always succeeds quietly', () => {
	assert.deepEqual(fkill('--silent', 'no-such-process-anywhere'), {status: 0, stderr: ''});
});
