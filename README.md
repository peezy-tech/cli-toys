# cli-toys

`cli-toys` is a tiny downstream package used to test codex-toys workspace
automation against a native upstream CLI.

The generated file in `src/generated/cli-utility-bindings.ts` comes from the
latest GitHub release of the `cli-utility` binary:

```bash
npm run generate:bindings
npm run release:check
```

For local development against a checkout:

```bash
CLI_UTILITY_BIN=/home/peezy/repos/cli-utility/zig-out/bin/cli-utility npm run generate:bindings
```
