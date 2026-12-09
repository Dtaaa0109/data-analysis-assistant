import { isTemporalColumn, pickGroupColumn } from './columns.js';
import { fmt } from './format.js';
import { groupMeans, numericStats, numericValues, pearson } from './stats.js';

export function buildConclusions(rows, columns, kinds) {
  if (!rows.length) return [{ rule: '筛选', text: '当前筛选条件下没有数据。' }];

  const lines = [];
  const numeric = columns.filter((col) => kinds[col] === 'numeric');
  lines.push({
    rule: '计数',
    text: `当前共${rows.length}行、${columns.length}列，其中数值列${numeric.length}个。`,
  });

  const groupCol = pickGroupColumn(columns, kinds, rows);
  const timeCol = columns.find((col) => isTemporalColumn(col, kinds[col], rows));

  for (const col of numeric) {
    const temporal = isTemporalColumn(col, kinds[col], rows);
    const stats = numericStats(rows, col);
    if (!stats.count) {
      lines.push({ rule: '描述统计', text: `${col}没有有效数值，缺失${stats.missing}条。` });
      continue;
    }
    lines.push({
      rule: '描述统计',
      text: `${col}的均值为${fmt(stats.mean)}，中位数为${fmt(stats.median)}，最小值为${fmt(stats.min)}，最大值为${fmt(stats.max)}，缺失${stats.missing}条。`,
    });
    if (temporal) continue;
    if (stats.count >= 2 && stats.std != null) {
      let text = `${col}的极差为${fmt(stats.range)}，标准差为${fmt(stats.std)}。`;
      if (stats.mean !== 0) {
        const cv = stats.std / Math.abs(stats.mean);
        const level = cv >= 0.25 ? '离散程度较大' : cv <= 0.08 ? '数值较为集中' : '离散程度中等';
        text = `${col}${level}，极差为${fmt(stats.range)}，标准差为${fmt(stats.std)}。`;
      }
      lines.push({ rule: '极差与标准差', text });
    }
    if (groupCol) {
      const groups = groupMeans(rows, groupCol, col);
      if (groups.length >= 2) lines.push({ rule: '分组均值', text: groupSentence(col, groupCol, groups) });
    }
  }

  if (timeCol) {
    for (const col of numeric) {
      if (col === timeCol || isTemporalColumn(col, kinds[col], rows)) continue;
      const text = trendSentence(rows, timeCol, col);
      if (text) lines.push({ rule: '前后半段均值', text });
    }
  }

  const measures = numeric.filter((col) => !isTemporalColumn(col, kinds[col], rows));
  const pairs = [];
  for (let i = 0; i < measures.length; i += 1) {
    for (let j = i + 1; j < measures.length; j += 1) {
      const result = pearson(rows, measures[i], measures[j]);
      if (result && result.n >= 5 && !result.constant) {
        pairs.push({ a: measures[i], b: measures[j], ...result });
      }
    }
  }
  pairs.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  const notable = pairs.filter((item) => Math.abs(item.r) >= 0.2).slice(0, 3);
  if (measures.length >= 2 && pairs.length && !notable.length) {
    lines.push({ rule: '皮尔逊相关系数', text: '各数值列之间没有明显的线性相关。' });
  }
  for (const item of notable) {
    const strength = Math.abs(item.r) >= 0.7 ? '较强' : Math.abs(item.r) >= 0.4 ? '中等' : '较弱';
    const direction = item.r >= 0 ? '正' : '负';
    lines.push({
      rule: '皮尔逊相关系数',
      text: `${item.a}与${item.b}呈${strength}${direction}相关（相关系数${fmt(item.r)}，有效样本${item.n}条）。`,
    });
  }
  return lines;
}

function groupSentence(col, groupCol, groups) {
  const sorted = [...groups].sort((a, b) => b.mean - a.mean || a.name.localeCompare(b.name, 'zh-CN', { numeric: true }));
  const highest = fmt(sorted[0].mean);
  const lowest = fmt(sorted[sorted.length - 1].mean);
  if (highest === lowest) return `按${groupCol}比较，${col}在各组的均值基本相同。`;
  const highNames = sorted.filter((item) => fmt(item.mean) === highest).map((item) => item.name);
  const lowNames = sorted.filter((item) => fmt(item.mean) === lowest).map((item) => item.name);
  const highText = highNames.length > 1 ? `${highNames.join('、')}（并列${highest}）` : `${highNames[0]}（${highest}）`;
  const lowText = lowNames.length > 1 ? `${lowNames.join('、')}（并列${lowest}）` : `${lowNames[0]}（${lowest}）`;
  return `按${groupCol}比较，${col}均值最高的是${highText}，最低的是${lowText}。`;
}

export function trendSentence(rows, timeCol, valueCol) {
  const keys = [];
  const seen = new Set();
  for (const row of rows) {
    const value = row[timeCol];
    if (value === null || value === undefined || value === '') continue;
    const key = String(value);
    if (seen.has(key)) continue;
    seen.add(key);
    keys.push(key);
  }
  keys.sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
  if (keys.length < 4) return null;

  let firstKeys;
  let secondKeys;
  if (keys.length % 2 === 1) {
    const mid = (keys.length - 1) / 2;
    firstKeys = keys.slice(0, mid);
    secondKeys = keys.slice(mid + 1);
  } else {
    const mid = keys.length / 2;
    firstKeys = keys.slice(0, mid);
    secondKeys = keys.slice(mid);
  }

  const meanOf = (set) => {
    const lookup = new Set(set);
    const values = [];
    for (const row of rows) {
      if (!lookup.has(String(row[timeCol] ?? ''))) continue;
      const value = row[valueCol];
      if (typeof value === 'number' && Number.isFinite(value)) values.push(value);
    }
    if (!values.length) return null;
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  };

  const before = meanOf(firstKeys);
  const after = meanOf(secondKeys);
  if (before == null || after == null) return null;
  const all = numericValues(rows, valueCol);
  const range = all.length ? Math.max(...all) - Math.min(...all) : 0;
  const diff = after - before;
  const threshold = Math.max(range * 0.05, 0.0001);
  let ending = '整体基本平稳。';
  if (Math.abs(diff) > threshold) ending = diff > 0 ? '整体呈上升趋势。' : '整体呈下降趋势。';
  return `按${timeCol}排序后，${valueCol}前半段均值为${fmt(before)}，后半段均值为${fmt(after)}，${ending}`;
}
