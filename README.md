<img src="assets/icon.svg" width="64" height="64" alt="">

# fkill-blood

Fabulously kill processes, by name, PID or port. This is [`fkill-cli`](https://github.com/sindresorhus/fkill-cli) rewritten in [Blood](https://blood-lang.org): one native binary for macOS (Apple silicon), Linux and Windows that asks the operating system directly instead of running `ps`, `lsof`, `netstat` or `taskkill`.

```sh
npm install --global @cyca/fkill-blood
```

```
$ fkill 1337                 # a PID
$ fkill safari               # a name, in any case
$ fkill :8080                # whatever listens on a port
$ fkill 1337 safari :8080    # several at once
$ fkill                      # pick from a list
```

| Option | |
|---|---|
| `-f`, `--force` | Force kill |
| `-v`, `--verbose` | Show process arguments in the list (not on Windows) |
| `-s`, `--silent` | Silently kill and always exit with code 0 |
| `-t`, `--force-after-timeout <N>` | Force kill processes which didn't exit after N seconds |
| `--smart-case` | Case-insensitive unless a name contains uppercase |
| `--case-sensitive` | Force case-sensitive matching |

The list searches as you type: by name, PID or `:port`. 🚦 marks high CPU use and 🐏 high memory use.

It exits with 0 when everything named was killed, 1 when something wasn't, and 2 for a bad command line.

## Differences from fkill-cli

- A process that doesn't exist, or that you aren't allowed to kill, is reported right away. `fkill-cli` offers to use force, which can't help with either.
- A failure with `--force` prints one line rather than a stack trace.
- `--force-after-timeout` never forces an unrelated process that was given the same PID in the meantime.
- On Windows, a process with no window can't be asked to exit. `fkill` says so and offers force.

## Development

Install [Blood](https://blood-lang.org) 0.0.22 and Clang 16 or newer, plus `musl-dev` on Linux.

```sh
blood pkg fetch
blood test
blood build fkill.main -o fkill
FKILL=./fkill node --test --test-timeout=20000 test/smoke.test.mjs   # against real processes
```

- `src/procs/` reads the process table and ports, with one file for each operating system behind the `Processes` service. Tests swap in a fake one.
- `src/kill.blood` decides what an input names and how it is ended, `src/search.blood` ranks the list, and `src/prompt.blood` draws it.
- `npm/pack.mjs` wraps the binaries in one npm package for each platform. `@cyca/fkill-blood` installs the right one and runs it.

To release, set the version in `package.blood`, `src/main.blood` and `npm/fkill/package.json`, then push a `v<version>` tag. CI builds and tests every platform before it publishes. For anything else, start CI by hand with `gh workflow run ci.yml --ref <branch>`.

CI has no npm token. Instead, each package on npm trusts this repository's `ci.yml`. An npm owner sets that up once, less than 2 days before a release, because npm drops a trust that hasn't published by then. A new platform package has to be published by hand first.

```sh
npm login
for p in "" -darwin-arm64 -linux-arm64 -linux-x64 -win32-x64; do
  npm trust github "@cyca/fkill-blood$p" --repo cvpcasada/fkill-blood --file ci.yml --allow-publish --yes
  sleep 2
done
```

MIT
