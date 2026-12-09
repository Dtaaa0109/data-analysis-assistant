const DATE_RE = /^(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{4}年\d{1,2}月\d{1,2}日)$/;
const TEMPORAL_NAME = /日期|时间|时刻|小时|月份|学年|学期|年份|年月|周次|教学周|节次|序号/;
const GROUP_PRIORITY = [/班级/, /组别/, /小组/, /类别/, /项目/, /课程/, /性别/];

export function isBlank(value) {
  return value === null || value === undefined || value === '';
}

export function distinctValues(rows, col) {
  const seen = new Set();
  const values = [];
  for (const row of rows) {
    const value = row[col];
    if (isBlank(value)) continue;
    const key = String(value);
    if (seen.has(key)) continue;
    seen.add(key);
    values.push(value);
  }
  return values;
}

export function distinctCount(rows, col) {
  return distinctValues(rows, col).length;
}

export function looksLikeOrderedLabel(value) {
  return /^(?:第)?\d+(?:周|月|日|次|节)$/.test(value)
    || /^\d{4}[-/.年]\d{1,2}/.test(value)
    || /^\d{1,2}月$/.test(value)
    || /^(?:一|二|三|四|五|六|七|八|九|十|十一|十二)月$/.test(value);
}

export function isTemporalColumn(name, kind, rows) {
  if (kind === 'date') return true;
  if (TEMPORAL_NAME.test(String(name))) return true;
  if (!rows) return false;
  const values = [];
  for (const row of rows) {
    const value = row[name];
    if (!isBlank(value)) values.push(String(value));
  }
  if (values.length < 3) return false;
  const hits = values.filter(looksLikeOrderedLabel).length;
  return hits / values.length >= 0.7;
}

export function classifyColumn(values) {
  let numeric = 0;
  let date = 0;
  let text = 0;
  for (const value of values) {
    if (isBlank(value)) continue;
    if (typeof value === 'number' && Number.isFinite(value)) numeric += 1;
    else if (typeof value === 'string' && DATE_RE.test(value.trim())) date += 1;
    else text += 1;
  }
  const nonempty = numeric + date + text;
  if (!nonempty) return 'category';
  if (date / nonempty >= 0.7) return 'date';
  if (numeric / nonempty >= 0.8) return 'numeric';
  return 'category';
}

export function inferKinds(columns, rows) {
  const kinds = Object.create(null);
  for (const col of columns) kinds[col] = classifyColumn(rows.map((row) => row[col]));
  return kinds;
}

export function kindLabel(col, kind, rows) {
  if (isTemporalColumn(col, kind, rows)) return '顺序';
  if (kind === 'numeric') return '数值';
  return '类别';
}

export function pickGroupColumn(columns, kinds, rows) {
  const candidates = columns.filter((col) => {
    if (isTemporalColumn(col, kinds[col], rows)) return false;
    const count = distinctCount(rows, col);
    if (count < 2 || count > 20) return false;
    if (kinds[col] === 'numeric' && count > 12) return false;
    return true;
  });
  for (const pattern of GROUP_PRIORITY) {
    const found = candidates.find((col) => pattern.test(col));
    if (found) return found;
  }
  return candidates.find((col) => kinds[col] !== 'numeric') || candidates[0] || null;
}

export function filterableColumns(columns, kinds, rows) {
  return columns.filter((col) => {
    const count = distinctCount(rows, col);
    if (count < 2 || count > 50) return false;
    if (kinds[col] === 'numeric' && count > 20) return false;
    return true;
  });
}

export function defaultSelection(columns, kinds, rows) {
  const categories = columns.filter((col) => kinds[col] !== 'numeric');
  const preferred = categories.find((col) => /班级|组别|小组|类别|项目|课程/.test(col) && inRange(rows, col, 2, 12));
  const moderate = categories.find((col) => {
    const count = distinctCount(rows, col);
    return count >= 2 && count <= 12 && count / Math.max(rows.length, 1) < 0.85;
  });
  const temporal = columns.find((col) => isTemporalColumn(col, kinds[col], rows));
  const xCol = preferred || moderate || temporal || columns[0] || '';
  const measures = columns.filter((col) => kinds[col] === 'numeric' && !isTemporalColumn(col, kinds[col], rows) && col !== xCol);
  const fallback = columns.filter((col) => kinds[col] === 'numeric' && col !== xCol);
  const yCols = [measures[0] || fallback[0]].filter(Boolean);
  return { xCol, yCols };
}

function inRange(rows, col, min, max) {
  const count = distinctCount(rows, col);
  return count >= min && count <= max;
}
