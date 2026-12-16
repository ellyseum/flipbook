# flipbook

[![quality](https://github.com/ellyseum/flipbook/actions/workflows/quality.yml/badge.svg)](https://github.com/ellyseum/flipbook/actions/workflows/quality.yml)
[![license](https://img.shields.io/github/license/ellyseum/flipbook)](LICENSE)
[![node](https://img.shields.io/badge/node-%E2%89%A520-339933)](package.json)

Flipbook is an MCP server that lets an LLM drive a web app through its named UI states and capture screenshots of each one. The app registers its states in the page through `window.__flipbook__`; Flipbook opens the app in a Playwright-controlled Chromium, navigates to a state at a chosen viewport and theme, waits for the render to settle, and saves the capture. It can also capture a matrix of states, viewports and themes, and diff two capture runs.

## Status

An experiment from February 2026, not maintained. It is not published to npm: install it from a clone. The unit tests cover config loading, the state registry and types (23 tests); the capture and MCP paths have no automated tests.

## Install and run

```bash
git clone https://github.com/ellyseum/flipbook.git
cd flipbook
pnpm install
pnpm build
npx playwright install chromium
node bin/flipbook.js init      # writes flipbook.config.yaml in the current directory
node bin/flipbook.js serve     # MCP server on stdio
```

Add it to Claude Code as an MCP server by pointing a stdio server at `node <clone>/bin/flipbook.js serve --config <path to flipbook.config.yaml>`.

## Making an app testable

Call `registerFlipbook` from the app's entry point. Two methods are required and five are optional:

```ts
import { registerFlipbook } from '@ellyseum/flipbook/client';

registerFlipbook({
  getStates: () => [{ id: 'welcome.slide1', screen: 'welcome' /* ... */ }],
  goTo: async (id, vars) => { /* navigate */ },
});
```

`@ellyseum/flipbook/client/adapters/generic` maps state ids to URL routes and CSS classes for static pages. `flipbook.config.yaml.example` documents the config: app URL, viewports, themes, states with sub-states, and capture presets.

## MCP tools

`flipbook_list_states`, `flipbook_go_to`, `flipbook_capture`, `flipbook_capture_transition`, `flipbook_capture_sub_state`, `flipbook_capture_matrix`, `flipbook_get_transitions`, `flipbook_set_mode`, `flipbook_status`, `flipbook_diff`.

## Files

| Path | Contents |
|---|---|
| `src/mcp/` | stdio MCP server and tool definitions |
| `src/capture/` | Playwright browser, screenshots, stability wait, sequences |
| `src/client/` | in-page contract, `registerFlipbook`, adapters |
| `src/config/`, `src/state/`, `src/storage/` | config schema and loader, state registry, capture storage |
| `src/cli/` | the `flipbook` command |
| `flipbook.config.yaml.example` | annotated config |

## Commands

| Command | Does |
|---|---|
| `pnpm build` | compiles `src/` to `dist/` |
| `pnpm lint` | type-checks with `tsc --noEmit` |
| `pnpm test` | runs the vitest suite |
| `node bin/flipbook.js list` | lists registered states (run after `build`) |

This repository does not accept outside contributions; issues are welcome.

By [ellyseum](https://github.com/ellyseum).
