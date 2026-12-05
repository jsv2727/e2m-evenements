import { test } from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { decodeText, extensionOf, readCsv, readXlsx } from './file-import';

test('lit un .xlsx : en-têtes, dates, formules, texte enrichi', async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Budget');
  ws.addRow(['Département', 'Budget', 'Échéance', 'Total']);
  ws.addRow(['Son & Éclairage', 1200.5, new Date(Date.UTC(2027, 3, 8)), { formula: 'B2*2', result: 2401 }]);
  ws.addRow([]);
  ws.addRow([{ richText: [{ text: 'Sécu' }, { text: 'rité' }] }, 300]);
  const buffer = Buffer.from(await wb.xlsx.writeBuffer());

  const result = await readXlsx(buffer, 'budget.xlsx');
  assert.equal(result.type, 'table');
  if (result.type !== 'table') return;
  assert.equal(result.sheet, 'Budget');
  assert.deepEqual(result.rows, [
    { Département: 'Son & Éclairage', Budget: '1200.5', Échéance: '2027-04-08', Total: '2401' },
    { Département: 'Sécurité', Budget: '300', Échéance: '', Total: '' },
  ]);
});

test('fichier Excel endommagé → erreur claire', async () => {
  await assert.rejects(readXlsx(Buffer.from('pas un classeur'), 'x.xlsx'), /illisible/);
});

test('CSV en Windows-1252 (vieil export Excel) : accents conservés', () => {
  const latin1 = Buffer.from([0x50, 0x72, 0xe9, 0x6e, 0x6f, 0x6d, 0x0a, 0x48, 0xe9, 0x6c, 0xe8, 0x6e, 0x65]); // « Prénom\nHélène »
  assert.equal(decodeText(latin1), 'Prénom\nHélène');
  const result = readCsv(latin1, 'invites.csv');
  assert.deepEqual(result.type === 'table' && result.rows, [{ Prénom: 'Hélène' }]);
});

test('extension en minuscules', () => {
  assert.equal(extensionOf('Liste.XLSX'), 'xlsx');
  assert.equal(extensionOf('sans-extension'), '');
});
