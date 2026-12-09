import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as XLSX from '@e965/xlsx';
import { getSampleRows, SAMPLE_COLUMNS } from '../src/sample.js';

const folder = join(dirname(fileURLToPath(import.meta.url)), '../public/samples');
const rows = getSampleRows();
mkdirSync(folder, { recursive: true });
const lines = [
  SAMPLE_COLUMNS.join(','),
  ...rows.map((row) => SAMPLE_COLUMNS.map((col) => (row[col] == null ? '' : row[col])).join(',')),
];
writeFileSync(join(folder, '示例数据.csv'), `\uFEFF${lines.join('\r\n')}\r\n`);

const sheet = XLSX.utils.aoa_to_sheet([
  SAMPLE_COLUMNS,
  ...rows.map((row) => SAMPLE_COLUMNS.map((col) => row[col])),
]);
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, sheet, '课程记录');
writeFileSync(join(folder, '示例数据.xlsx'), XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }));
