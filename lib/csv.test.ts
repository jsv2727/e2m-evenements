import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectDelimiter, parseAmount, parseCsv, parseCsvRecords } from './csv';

test('virgule entre guillemets : la ligne garde ses colonnes', () => {
  const { headers, rows } = parseCsv('Prénom,Nom,Entreprise\nMartin,Tremblay,"Événements 2M, Inc."\n');
  assert.deepEqual(headers, ['Prénom', 'Nom', 'Entreprise']);
  assert.deepEqual(rows, [{ Prénom: 'Martin', Nom: 'Tremblay', Entreprise: 'Événements 2M, Inc.' }]);
});

test('guillemets doublés, retour de ligne dans un champ, fins de ligne Windows et BOM', () => {
  const csv = '﻿Nom;Notes\r\n"Vicky";"Dit ""bonjour""\r\nsur deux lignes"\r\n';
  assert.deepEqual(parseCsvRecords(csv), [['Nom', 'Notes'], ['Vicky', 'Dit "bonjour"\r\nsur deux lignes']]);
});

test('séparateur détecté : point-virgule (Excel en français), virgule, tabulation', () => {
  assert.equal(detectDelimiter('Département;Budget\nSon;1 200,50'), ';');
  assert.equal(detectDelimiter('a,b,c\n1,2,3'), ',');
  assert.equal(detectDelimiter('a\tb\n1\t2'), '\t');
  assert.equal(detectDelimiter('"x;y",b\n'), ',');
});

test('lignes vides ignorées, colonnes manquantes complétées, en-têtes vides ou doublés renommés', () => {
  const { headers, rows } = parseCsv('Nom,,Nom\n\nA\n');
  assert.deepEqual(headers, ['Nom', 'Colonne 2', 'Nom (2)']);
  assert.deepEqual(rows, [{ Nom: 'A', 'Colonne 2': '', 'Nom (2)': '' }]);
});

test('montants québécois et anglais', () => {
  assert.equal(parseAmount('1 234,50 $'), 1234.5);
  assert.equal(parseAmount('1 234,5'), 1234.5);
  assert.equal(parseAmount('1,234.50'), 1234.5);
  assert.equal(parseAmount('71 000 $'), 71000);
  assert.equal(parseAmount('11250'), 11250);
  assert.equal(parseAmount('1.234,50'), 1234.5);
  assert.equal(parseAmount(42), 42);
  assert.ok(Number.isNaN(parseAmount('abc')));
  assert.ok(Number.isNaN(parseAmount('')));
});
