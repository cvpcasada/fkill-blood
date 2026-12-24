#!/usr/bin/env node
'use strict';
// Runs the native binary from this platform's optional dependency.
const {spawnSync} = require('node:child_process');

const isWindows = process.platform === 'win32';
// Windows on ARM runs the x64 binary.
const target = `${process.platform}-${isWindows ? 'x64' : process.arch}`;

let binary;
try {
	binary = require.resolve(`@cyca/fkill-blood-${target}/fkill${isWindows ? '.exe' : ''}`);
} catch {
	console.error(`fkill: no binary for ${target}. If this platform is supported, reinstall without --no-optional or --omit=optional.`);
	process.exit(1);
}

const arguments_ = process.argv.slice(2);

// Becomes the binary where Node.js can (22.15 and later, not on Windows), so no Node.js process waits around.
if (process.execve && !isWindows) {
	process.execve(binary, [binary, ...arguments_], process.env);
}

const {status, error} = spawnSync(binary, arguments_, {stdio: 'inherit'});
if (error) {
	console.error(`fkill: ${error.message}`);
}

process.exitCode = status ?? 1;
