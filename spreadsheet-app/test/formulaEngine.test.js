'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  Spreadsheet,
  colLettersToIndex,
  colIndexToLetters,
  parseRef,
  expandRange,
} = require('../src/formulaEngine');

test('column letter <-> index conversion', () => {
  assert.equal(colLettersToIndex('A'), 0);
  assert.equal(colLettersToIndex('Z'), 25);
  assert.equal(colLettersToIndex('AA'), 26);
  assert.equal(colIndexToLetters(0), 'A');
  assert.equal(colIndexToLetters(25), 'Z');
  assert.equal(colIndexToLetters(26), 'AA');
});

test('parseRef parses cell references', () => {
  assert.deepEqual(parseRef('A1'), { col: 0, row: 0 });
  assert.deepEqual(parseRef('B10'), { col: 1, row: 9 });
  assert.equal(parseRef('bad'), null);
});

test('expandRange expands a rectangular range in reading order', () => {
  assert.deepEqual(expandRange('A1', 'B2'), ['A1', 'B1', 'A2', 'B2']);
  assert.deepEqual(expandRange('B2', 'A1'), ['A1', 'B1', 'A2', 'B2']);
});

test('plain numeric and text cells', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '42');
  sheet.setCell('A2', 'hello');
  assert.deepEqual(sheet.getDisplayValue('A1'), { value: 42, error: null });
  assert.deepEqual(sheet.getDisplayValue('A2'), { value: 'hello', error: null });
});

test('empty cell resolves to 0 in arithmetic', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '=B1+1');
  assert.deepEqual(sheet.getDisplayValue('A1'), { value: 1, error: null });
});

test('basic arithmetic with operator precedence and parentheses', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '=2+3*4');
  sheet.setCell('A2', '=(2+3)*4');
  sheet.setCell('A3', '=2^3^2'); // left-assoc in this engine: (2^3)^2 = 64
  sheet.setCell('A4', '=-3+5');
  sheet.setCell('A5', '=10/4');
  assert.equal(sheet.getDisplayValue('A1').value, 14);
  assert.equal(sheet.getDisplayValue('A2').value, 20);
  assert.equal(sheet.getDisplayValue('A3').value, 64);
  assert.equal(sheet.getDisplayValue('A4').value, 2);
  assert.equal(sheet.getDisplayValue('A5').value, 2.5);
});

test('cell references and recalculation on change', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '10');
  sheet.setCell('A2', '20');
  sheet.setCell('A3', '=A1+A2');
  assert.equal(sheet.getDisplayValue('A3').value, 30);

  sheet.setCell('A1', '100');
  assert.equal(sheet.getDisplayValue('A3').value, 120);
});

test('SUM/AVERAGE/MIN/MAX/COUNT over a range', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '1');
  sheet.setCell('A2', '2');
  sheet.setCell('A3', '3');
  sheet.setCell('A4', '=SUM(A1:A3)');
  sheet.setCell('A5', '=AVERAGE(A1:A3)');
  sheet.setCell('A6', '=MIN(A1:A3)');
  sheet.setCell('A7', '=MAX(A1:A3)');
  sheet.setCell('A8', '=COUNT(A1:A3)');
  assert.equal(sheet.getDisplayValue('A4').value, 6);
  assert.equal(sheet.getDisplayValue('A5').value, 2);
  assert.equal(sheet.getDisplayValue('A6').value, 1);
  assert.equal(sheet.getDisplayValue('A7').value, 3);
  assert.equal(sheet.getDisplayValue('A8').value, 3);
});

test('IF, comparisons, AND/OR/NOT', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '5');
  sheet.setCell('A2', '=IF(A1>3, "big", "small")');
  sheet.setCell('A3', '=AND(A1>3, A1<10)');
  sheet.setCell('A4', '=OR(A1>100, A1<10)');
  sheet.setCell('A5', '=NOT(A1>100)');
  assert.equal(sheet.getDisplayValue('A2').value, 'big');
  assert.equal(sheet.getDisplayValue('A3').value, true);
  assert.equal(sheet.getDisplayValue('A4').value, true);
  assert.equal(sheet.getDisplayValue('A5').value, true);
});

test('ABS and ROUND', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '=ABS(-7)');
  sheet.setCell('A2', '=ROUND(3.14159, 2)');
  assert.equal(sheet.getDisplayValue('A1').value, 7);
  assert.equal(sheet.getDisplayValue('A2').value, 3.14);
});

test('division by zero produces #DIV/0!', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '=1/0');
  assert.deepEqual(sheet.getDisplayValue('A1'), { value: null, error: '#DIV/0!' });
});

test('unknown function produces #NAME?', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '=NOPE(1)');
  assert.equal(sheet.getDisplayValue('A1').error, '#NAME?');
});

test('direct circular reference is detected', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '=A1+1');
  assert.equal(sheet.getDisplayValue('A1').error, '#CIRC!');
});

test('indirect circular reference is detected', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '=A2');
  sheet.setCell('A2', '=A3');
  sheet.setCell('A3', '=A1');
  assert.equal(sheet.getDisplayValue('A1').error, '#CIRC!');
  assert.equal(sheet.getDisplayValue('A2').error, '#CIRC!');
  assert.equal(sheet.getDisplayValue('A3').error, '#CIRC!');
});

test('malformed formula produces a syntax error instead of throwing', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '=1+');
  assert.equal(sheet.getDisplayValue('A1').error, '#SYNTAX?');
});

test('serialization round-trip via toJSON/fromJSON', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '5');
  sheet.setCell('A2', '=A1*2');
  const json = sheet.toJSON();
  const restored = Spreadsheet.fromJSON(json);
  assert.equal(restored.getDisplayValue('A2').value, 10);
});

test('deleting a cell by setting it empty clears it', () => {
  const sheet = new Spreadsheet();
  sheet.setCell('A1', '5');
  sheet.setCell('A1', '');
  assert.deepEqual(sheet.getDisplayValue('A1'), { value: 0, error: null });
  assert.equal(sheet.getRaw('A1'), '');
});
