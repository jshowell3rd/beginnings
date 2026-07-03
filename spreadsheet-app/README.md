# Sheets

A basic spreadsheet app for macOS, built with Electron.

## Features

- Grid of cells (columns A–Z, rows 1–100) with keyboard navigation (arrows, Tab, Enter)
- Formula bar with live editing
- Formulas starting with `=`, including:
  - Arithmetic: `+ - * / ^` and parentheses, e.g. `=(A1+B1)*2`
  - Cell references and ranges: `A1`, `A1:A10`
  - Functions: `SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `ABS`, `ROUND`, `IF`, `AND`, `OR`, `NOT`, `CONCAT`
  - Comparisons: `= <> < <= > >=`
- Automatic recalculation with circular-reference detection (`#CIRC!`)
- Error cells: `#DIV/0!`, `#VALUE!`, `#NAME?`, `#SYNTAX?`
- Native macOS menu: New, Open, Save, Save As, Export as CSV
- Save/load documents as JSON (`.json`), export computed values as CSV

## Requirements

- macOS
- [Node.js](https://nodejs.org/) 18+ and npm

## Running in development

```sh
cd spreadsheet-app
npm install
npm start
```

## Running the unit tests

The formula engine (`src/formulaEngine.js`) is plain Node.js and can be tested without Electron:

```sh
npm test
```

## Building a distributable macOS app

```sh
npm install
npm run dist:mac
```

This produces a `.app` bundle plus a `.dmg` and `.zip` under `dist/`, using [electron-builder](https://www.electron.build/).

## Project layout

```
main.js              Electron main process: window, native menu, file I/O via IPC
preload.js            contextBridge API exposed to the renderer (window.sheetsAPI)
src/formulaEngine.js  Spreadsheet model: tokenizer, parser, evaluator, dependency
                      resolution with cycle detection (used by both the app and tests)
renderer/             UI: grid, formula bar, cell editing, keyboard handling
test/                 Unit tests for the formula engine (node:test)
```

## Keyboard shortcuts

| Action                  | Shortcut              |
|--------------------------|------------------------|
| Move selection           | Arrow keys             |
| Edit selected cell       | Enter, F2, or just type|
| Commit edit & move down  | Enter                  |
| Commit edit & move right | Tab                    |
| Cancel edit              | Escape                 |
| Clear cell                | Delete / Backspace   |
| New                      | Cmd+N                  |
| Open                     | Cmd+O                  |
| Save                     | Cmd+S                  |
| Save As                  | Cmd+Shift+S            |
| Export as CSV            | Cmd+E                  |

## Known limitations

This targets "basic" spreadsheet functionality, not full parity with Excel/Numbers:
single-cell selection only (no range select/copy-paste of ranges), no cell formatting,
no undo/redo beyond the OS text-field undo, no charts/pivot tables.
