import * as XLSX from '@e965/xlsx';
import { inferKinds } from './columns.js';

const MAX_ROWS = 20000;
const MAX_COLUMNS = 40;

export function decodeTableText(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return stripBom(new TextDecoder('utf-16le').decode(bytes));
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return stripBom(new TextDecoder('utf-16be').decode(bytes));
  }
  try {
    return stripBom(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  } catch {
    return stripBom(new TextDecoder('gb18030').decode(bytes));
  }
}

function stripBom(text) {
  return text.replace(/^\uFEFF/, '');
}

const KNOWN_UNITS = new Set([
  'cm', 'mm', 'km', 'dm', 'nm', 'um', 'μm', 'm', 's', 'ms', 'min', 'h', 'kg', 'mg', 'g',
  'ml', 'l', 'mol', 'pa', 'kpa', 'mpa', 'n', 'v', 'mv', 'a', 'ma', 'w', 'hz', 'khz',
  '°c', '℃', '度', '秒', '分钟', '小时', '厘米', '毫米', '米', '千克', '克', '毫升', '升', '分',
]);

function toHalfWidth(text) {
  return text
    .replace(/[０-９]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/[Ａ-Ｚａ-ｚ]/g, (char) => String.fromCharCode(char.charCodeAt(0) - 0xfee0))
    .replace(/．/g, '.')
    .replace(/－/g, '-')
    .replace(/％/g, '%');
}

function isKnownUnit(unit) {
  return KNOWN_UNITS.has(unit.trim().toLowerCase()) || KNOWN_UNITS.has(unit.trim());
}

export function cleanCell(value) {
  if (value == null || value === '') return { value: null, tags: [] };
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return { value: null, tags: [] };
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return { value: `${value.getFullYear()}-${month}-${day}`, tags: [] };
  }
  if (typeof value === 'number') return { value: Number.isFinite(value) ? value : null, tags: [] };
  if (typeof value === 'boolean') return { value: value ? '是' : '否', tags: [] };
  if (typeof value !== 'string') return { value: null, tags: [] };

  const tags = [];
  let text = value;
  if (/[０-９Ａ-Ｚａ-ｚ．－％]/.test(text)) tags.push('fullwidth');
  text = toHalfWidth(text);
  if (text !== text.trim()) tags.push('space');
  text = text.trim();
  if (!text || text === '—' || text === '-' || text === 'NA' || text === 'N/A' || /^null$/i.test(text) || text === '缺失') {
    return { value: null, tags: [] };
  }
  if (/[,，]/.test(text)) tags.push('comma');
  let source = text.replace(/,/g, '').replace(/，/g, '');
  if (source.endsWith('%')) {
    tags.push('percent');
    source = source.slice(0, -1).trim();
  }
  const withSpace = source.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(?:\s+)(.+)$/i);
  const stuck = source.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([^\d.+-].*)$/i);
  const unitMatch = withSpace || stuck;
  if (unitMatch && isKnownUnit(unitMatch[2])) {
    tags.push('unit');
    source = unitMatch[1];
  }
  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(source)) {
    const numeric = Number(source);
    if (Number.isFinite(numeric)) return { value: numeric, tags };
  }
  return { value: text, tags: [] };
}

export function normalizeCell(value) {
  return cleanCell(value).value;
}

const CLEAN_NOTES = {
  space: '去掉了数字前后的空格',
  unit: '去掉了粘在数字后面的单位',
  comma: '去掉了千分位逗号',
  percent: '把百分号换成了数字',
  fullwidth: '把全角数字换成了半角',
};

export function cleaningNote(rows) {
  const kinds = new Set();
  let cells = 0;
  rows.forEach((row) => {
    row.forEach((item) => {
      if (typeof item.value !== 'number' || !item.tags.length) return;
      cells += 1;
      item.tags.forEach((tag) => kinds.add(tag));
    });
  });
  if (!cells) return '';
  const parts = [...kinds].map((tag) => CLEAN_NOTES[tag]).filter(Boolean);
  return `已整理${cells}个单元格：${parts.join('，')}。`;
}

function detectDelimiter(text) {
  const line = text.split(/\r?\n/).find((item) => item.trim()) || '';
  const counts = { ',': 0, '\t': 0, ';': 0 };
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (char === '"') quoted = !quoted;
    else if (!quoted && counts[char] !== undefined) counts[char] += 1;
  }
  let best = ',';
  let bestCount = counts[','];
  if (counts['\t'] > bestCount) {
    best = '\t';
    bestCount = counts['\t'];
  }
  if (counts[';'] > bestCount) best = ';';
  return best;
}

export function parseCsv(text) {
  const source = stripBom(text);
  const delimiter = detectDelimiter(source);
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === delimiter) {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (char !== '\r') cell += char;
  }
  if (cell.length || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

function countFilled(row) {
  return row.filter((cell) => cell !== null && cell !== undefined && String(cell).trim() !== '').length;
}

export function matrixToTable(matrix) {
  const notes = [];
  const parsed = (matrix || []).map((row) => (row || []).map((cell) => cleanCell(cell)));
  const cleaned = parsed.map((row) => row.map((item) => item.value));
  while (cleaned.length && countFilled(cleaned[cleaned.length - 1]) === 0) cleaned.pop();
  if (!cleaned.length || cleaned.every((row) => countFilled(row) === 0)) {
    return { error: '文件是空的，没有可分析的数据。' };
  }

  let headerIndex = 0;
  if (cleaned.length >= 2 && countFilled(cleaned[0]) === 1 && countFilled(cleaned[1]) >= 2) {
    headerIndex = 1;
    notes.push('已将第1行识别为标题，第2行作为表头。');
  }

  const header = cleaned[headerIndex] || [];
  const seen = new Map();
  const named = header.map((cell, index) => {
    let name = cell == null ? '' : String(cell).trim();
    if (!name) name = `列${index + 1}`;
    const count = (seen.get(name) || 0) + 1;
    seen.set(name, count);
    return count === 1 ? name : `${name}(${count})`;
  });
  const keep = named.map((_, index) => {
    const headerFilled = header[index] != null && String(header[index]).trim() !== '';
    if (headerFilled) return true;
    return cleaned.slice(headerIndex + 1).some((row) => row[index] != null);
  });
  const indexes = named.map((_, index) => index).filter((index) => keep[index]);
  if (!indexes.length) return { error: '文件是空的，没有可分析的数据。' };
  if (indexes.length > MAX_COLUMNS) notes.push(`列数较多，仅分析前${MAX_COLUMNS}列。`);
  const used = indexes.slice(0, MAX_COLUMNS);
  const columns = used.map((index) => named[index]);

  const rows = [];
  let truncated = false;
  for (const source of cleaned.slice(headerIndex + 1)) {
    if (countFilled(source) === 0) continue;
    const row = Object.create(null);
    used.forEach((position, index) => {
      row[columns[index]] = source[position] ?? null;
    });
    rows.push(row);
    if (rows.length >= MAX_ROWS) {
      truncated = true;
      break;
    }
  }
  if (!rows.length) return { error: '文件是空的，没有可分析的数据。' };
  if (truncated) notes.push(`数据超过${MAX_ROWS}行，仅分析前${MAX_ROWS}行。`);
  const cleanedNote = cleaningNote(parsed.slice(headerIndex + 1));
  if (cleanedNote) notes.push(cleanedNote);
  return { columns, rows, notes };
}

export function parseArrayBuffer(buffer, filename) {
  const ext = String(filename || '').split('.').pop().toLowerCase();
  if (!['csv', 'xlsx', 'xls'].includes(ext)) {
    return { error: '暂不支持该文件类型，请上传xlsx、xls或csv文件。' };
  }
  try {
    const table = ext === 'csv' ? parseCsvTable(buffer) : parseWorkbook(buffer, ext);
    if (table.error) return table;
    const kinds = inferKinds(table.columns, table.rows);
    if (!table.columns.some((col) => kinds[col] === 'numeric')) {
      return { error: '没有找到数值列，请确认表格里有可以计算的数字。' };
    }
    return { ...table, kinds };
  } catch {
    return { error: '无法读取这个文件，请确认它是未损坏的Excel或CSV。' };
  }
}

function parseCsvTable(buffer) {
  const text = decodeTableText(buffer);
  if (!text.trim()) return { error: '文件是空的，没有可分析的数据。' };
  return matrixToTable(parseCsv(text));
}

function looksLikeSpreadsheet(data, ext) {
  if (ext === 'xlsx') return data.length >= 2 && data[0] === 0x50 && data[1] === 0x4b;
  if (ext === 'xls') return data.length >= 4 && data[0] === 0xd0 && data[1] === 0xcf && data[2] === 0x11 && data[3] === 0xe0;
  return false;
}

function parseWorkbook(buffer, ext) {
  const data = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (!looksLikeSpreadsheet(data, ext)) {
    return { error: '无法读取这个文件，请确认它是未损坏的Excel或CSV。' };
  }
  const workbook = XLSX.read(data, { type: 'array', cellDates: true });
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const matrix = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null, blankrows: false });
    const table = matrixToTable(matrix);
    if (table.error) continue;
    const notes = [...(table.notes || [])];
    if (workbook.SheetNames.length > 1) {
      notes.push(`工作簿里有${workbook.SheetNames.length}个工作表，本次使用「${sheetName}」。`);
    } else {
      notes.push(`已读取工作表「${sheetName}」。`);
    }
    return { ...table, notes, sheetName };
  }
  return { error: '文件是空的，没有可分析的数据。' };
}
