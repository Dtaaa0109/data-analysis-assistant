import { isTemporalColumn } from './columns.js';

function observationCounts(rows, xCol, yCol) {
  const counts = new Map();
  for (const row of rows) {
    const category = row[xCol];
    if (category === null || category === undefined || category === '') continue;
    const key = String(category);
    if (!counts.has(key)) counts.set(key, 0);
    const value = row[yCol];
    if (typeof value === 'number' && Number.isFinite(value)) counts.set(key, counts.get(key) + 1);
  }
  return [...counts.values()];
}

export function recommend({ kinds, rows, xCol, yCols }) {
  if (!xCol || !yCols?.length) return null;
  if (!yCols.every((col) => kinds[col] === 'numeric')) return null;

  const temporal = isTemporalColumn(xCol, kinds[xCol], rows);
  if (kinds[xCol] === 'numeric' && !temporal) {
    return {
      type: 'scatter',
      text: `「${xCol}」和「${yCols.join('、')}」都是数值，散点图适合观察它们之间的关系。`,
    };
  }
  if (temporal) {
    return {
      type: 'line',
      text: `「${xCol}」按时间或顺序排列，折线图适合观察变化趋势。`,
    };
  }

  const counts = observationCounts(rows, xCol, yCols[0]);
  const repeated = counts.filter((count) => count >= 4).length >= 2;
  if (yCols.length === 1 && repeated) {
    return {
      type: 'box',
      text: `「${xCol}」里至少有两类各含4条以上记录，箱线图适合比较数值分布。`,
    };
  }

  const present = counts.filter((count) => count > 0);
  const values = rows.map((row) => row[yCols[0]]).filter((value) => typeof value === 'number' && Number.isFinite(value));
  const nonNegative = values.length > 0 && values.every((value) => value >= 0);
  const singleEach = present.length >= 2 && present.length <= 6 && present.every((count) => count === 1);
  if (yCols.length === 1 && singleEach && nonNegative) {
    return {
      type: 'pie',
      text: `「${xCol}」不超过6类，且每类只有一条非负数值，饼图适合看占比。`,
    };
  }
  if (yCols.length > 1) {
    return {
      type: 'bar',
      text: '有多个数值列需要并列比较，柱状图适合放在一起看高低。',
    };
  }
  return {
    type: 'bar',
    text: `这是「${xCol}」各类别的数值对比，柱状图适合比较高低。`,
  };
}
