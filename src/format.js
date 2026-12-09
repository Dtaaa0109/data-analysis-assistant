export const FONT =
  '"PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "WenQuanYi Micro Hei", "Droid Sans Fallback", sans-serif';

export function fmt(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  const rounded = Math.round((n + Number.EPSILON) * 100) / 100;
  if (Object.is(rounded, -0)) return '0';
  return String(rounded);
}

export function fmtFull(n) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return '—';
  if (Object.is(n, -0)) return '0';
  if (Number.isInteger(n)) return String(n);
  return n.toFixed(6).replace(/0+$/, '').replace(/\.$/, '');
}

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function autoTitle(type, xCol, yCols) {
  const y = (yCols || []).join('、');
  if (!xCol || !y) return '未命名图表';
  if (type === 'line') return `${y}随${xCol}的变化`;
  if (type === 'pie') return `各${xCol}的${yCols[0]}占比`;
  if (type === 'scatter') return `${xCol}与${y}的关系`;
  if (type === 'box') return `各${xCol}的${yCols[0]}分布`;
  return `各${xCol}的${y}均值`;
}

export const CHART_LABELS = {
  bar: '柱状图',
  line: '折线图',
  pie: '饼图',
  scatter: '散点图',
  box: '箱线图',
};
