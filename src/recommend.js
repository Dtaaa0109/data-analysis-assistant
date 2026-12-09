import { isTemporalColumn } from './columns.js';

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
  return {
    type: 'bar',
    text: `「${xCol}」是类别，柱状图适合比较各类别的高低。需要看分布时可以改用箱线图。`,
  };
}
