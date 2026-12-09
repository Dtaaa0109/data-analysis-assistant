import { fmt, fmtFull, esc, FONT } from './format.js';
import { paletteById } from './palettes.js';
import { fiveNumber } from './stats.js';

function paletteColors(colors) {
  return colors?.length ? colors : paletteById('academic').colors;
}

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function collectGroups(rows, xCol, yCols) {
  const map = new Map();
  for (const row of rows) {
    const category = row[xCol];
    if (category === null || category === undefined || category === '') continue;
    const key = String(category);
    if (!map.has(key)) map.set(key, Object.fromEntries(yCols.map((col) => [col, []])));
    const bucket = map.get(key);
    for (const col of yCols) {
      if (isNumber(row[col])) bucket[col].push(row[col]);
    }
  }
  const keys = [...map.keys()].sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }));
  return { map, keys };
}

function tip(lines) {
  return lines.map((line) => esc(line)).join('<br/>');
}

function axisFont() {
  return { color: '#1c2430', fontFamily: FONT };
}

function baseGrid(rotated = false, yName = '') {
  return { left: 8, right: 18, top: yName ? 42 : 28, bottom: rotated ? 68 : 46, containLabel: true };
}

function categoryAxis(name, categories) {
  const rotated = categories.length > 8;
  return {
    type: 'category',
    name,
    nameLocation: 'middle',
    nameGap: rotated ? 48 : 30,
    data: categories,
    axisLabel: { interval: 0, rotate: rotated ? 32 : 0, hideOverlap: true, ...axisFont() },
    nameTextStyle: axisFont(),
  };
}

function valueAxis(name, scale, location = 'middle') {
  return {
    type: 'value',
    name: name || '',
    nameLocation: location,
    nameGap: name ? (location === 'end' ? 8 : 28) : 8,
    scale,
    nameTextStyle: { ...axisFont(), align: location === 'end' ? 'left' : 'center' },
    axisLabel: { ...axisFont(), formatter: (value) => fmt(value) },
  };
}

export function buildChartModel({ rows, xCol, yCols, chartType, colors, xAxisName, yAxisName }) {
  if (!rows.length) return { error: '当前筛选条件下没有数据。' };
  if (!xCol || !yCols.length) return { error: '请选择横轴，并至少勾选一个数值列。' };
  const palette = paletteColors(colors);
  const xName = xAxisName || xCol;
  const yName = yAxisName || '';
  if (chartType === 'scatter') return buildScatter(rows, xCol, yCols, palette, xName, yName);
  if (chartType === 'box') return buildBox(rows, xCol, yCols, palette, xName, yName);
  if (chartType === 'pie') return buildPie(rows, xCol, yCols, palette);
  return buildCartesian(rows, xCol, yCols, chartType === 'line' ? 'line' : 'bar', palette, xName, yName);
}

function buildCartesian(rows, xCol, yCols, type, palette, xName, yName) {
  const { map, keys } = collectGroups(rows, xCol, yCols);
  const categories = keys.filter((key) => yCols.some((col) => map.get(key)[col].length));
  if (!categories.length) return { error: '这一列在当前数据里没有可绘制的数值。' };

  const series = yCols.map((col) => ({
    name: col,
    type,
    data: categories.map((key) => {
      const list = map.get(key)[col];
      return list.length ? list.reduce((sum, value) => sum + value, 0) / list.length : null;
    }),
    barMaxWidth: 42,
    symbol: 'circle',
    symbolSize: 8,
    connectNulls: false,
  }));

  const option = {
    color: palette,
    animationDuration: 300,
    textStyle: axisFont(),
    legend: { show: series.length > 1, top: 0, textStyle: axisFont() },
    tooltip: {
      trigger: 'axis',
      backgroundColor: '#fff',
      borderColor: '#e4ddd0',
      textStyle: axisFont(),
      formatter(params) {
        const items = Array.isArray(params) ? params : [params];
        return tip([
          String(items[0]?.axisValue ?? ''),
          ...items.map((item) => `${item.seriesName}：${item.value == null ? '—' : fmt(item.value)}`),
        ]);
      },
    },
    grid: baseGrid(categories.length > 8, yName),
    xAxis: categoryAxis(xName, categories),
    yAxis: valueAxis(yName, type === 'line', 'end'),
    series,
  };

  const summary = series.map((item) => `${item.name}：${categories.map((name, index) => `${name}：${item.data[index] == null ? '—' : fmt(item.data[index])}`).join('；')}`);
  return {
    option,
    note: '同一类别有多行时，已按均值汇总。',
    summary,
  };
}

function buildPie(rows, xCol, yCols, palette) {
  const yCol = yCols[0];
  const raw = rows.map((row) => row[yCol]).filter(isNumber);
  if (raw.some((value) => value < 0)) return { error: '饼图需要非负数值，当前列包含负数，请改用柱状图。' };
  const { map, keys } = collectGroups(rows, xCol, [yCol]);
  const parts = keys
    .map((key) => ({ name: key, value: map.get(key)[yCol].reduce((sum, value) => sum + value, 0) }))
    .filter((item) => item.value > 0);
  if (!parts.length) return { error: '数值合计为0，无法绘制饼图。' };
  const total = parts.reduce((sum, item) => sum + item.value, 0);
  const ignored = yCols.slice(1);
  const option = {
    color: palette,
    animationDuration: 300,
    textStyle: axisFont(),
    tooltip: {
      trigger: 'item',
      backgroundColor: '#fff',
      borderColor: '#e4ddd0',
      textStyle: axisFont(),
      formatter(params) {
        return tip([`${params.name}：${fmt(params.value)}`, `占比${fmt(params.percent)}%`]);
      },
    },
    legend: { bottom: 0, textStyle: axisFont() },
    series: [{
      name: yCol,
      type: 'pie',
      radius: '62%',
      center: ['50%', '45%'],
      data: parts,
      label: { formatter: (params) => `${params.name}\n${fmt(params.percent)}%` },
    }],
  };
  let note = '同一类别已按合计计算占比。';
  if (ignored.length) note = `饼图只使用「${yCol}」，未画入${ignored.join('、')}。`;
  return {
    option,
    note,
    summary: [parts.map((item) => `${item.name}：${fmt(item.value)}（${fmt((item.value / total) * 100)}%）`).join('；')],
  };
}

function buildScatter(rows, xCol, yCols, palette, xName, yName) {
  const xValues = rows.map((row) => row[xCol]).filter(isNumber);
  if (!xValues.length) return { error: '散点图的横轴需要是数值列。' };
  const series = yCols.map((col) => ({
    name: col,
    type: 'scatter',
    symbolSize: 11,
    data: rows.filter((row) => isNumber(row[xCol]) && isNumber(row[col])).map((row) => [row[xCol], row[col]]),
  })).filter((item) => item.data.length);
  if (!series.length) return { error: '没有成对的数值可以画成散点图。' };
  const option = {
    color: palette,
    animationDuration: 300,
    textStyle: axisFont(),
    legend: { show: series.length > 1, top: 0, textStyle: axisFont() },
    tooltip: {
      trigger: 'item',
      backgroundColor: '#fff',
      borderColor: '#e4ddd0',
      textStyle: axisFont(),
      formatter(params) {
        const [x, y] = params.value;
        return tip([`${xCol}：${fmtFull(x)}`, `${params.seriesName}：${fmtFull(y)}`]);
      },
    },
    grid: baseGrid(false, yName),
    xAxis: valueAxis(xName, true, 'middle'),
    yAxis: valueAxis(yName, true, 'end'),
    series,
  };
  return {
    option,
    note: `每个点对应一行。横轴为「${xCol}」，缺少数值的行已跳过。`,
    summary: series.map((item) => `${item.name}：${item.data.length}个点`),
  };
}

function buildBox(rows, xCol, yCols, palette, xName, yName) {
  const yCol = yCols[0];
  const { map, keys } = collectGroups(rows, xCol, [yCol]);
  const categories = keys.filter((key) => map.get(key)[yCol].length);
  if (!categories.length) return { error: '这一列在当前数据里没有可绘制的数值。' };
  if (categories.length > 30) return { error: '箱线图的分组超过30个。请改用类别较少的横轴，或改用散点图。' };

  const summaries = [];
  const boxes = [];
  const outliers = [];
  categories.forEach((name, index) => {
    const summary = fiveNumber(map.get(name)[yCol]);
    boxes.push([summary.min, summary.q1, summary.median, summary.q3, summary.max]);
    summary.outliers.forEach((value) => outliers.push([index, value]));
    summaries.push(`${name}：${summary.n}条，最小${fmt(summary.min)}，下四分位${fmt(summary.q1)}，中位数${fmt(summary.median)}，上四分位${fmt(summary.q3)}，最大${fmt(summary.max)}`);
  });

  const series = [{
    name: yCol,
    type: 'boxplot',
    data: boxes,
    itemStyle: { color: `${palette[0]}22`, borderColor: palette[0], borderWidth: 1.5 },
  }];
  if (outliers.length) {
    series.push({ name: '离群值', type: 'scatter', data: outliers, itemStyle: { color: palette[1] || palette[0] }, symbolSize: 8 });
  }
  const ignored = yCols.slice(1);
  const option = {
    color: palette,
    animationDuration: 300,
    textStyle: axisFont(),
    legend: { show: series.length > 1, top: 0, textStyle: axisFont() },
    tooltip: {
      trigger: 'item',
      backgroundColor: '#fff',
      borderColor: '#e4ddd0',
      textStyle: axisFont(),
      formatter(params) {
        if (params.seriesType === 'scatter') return tip([`${params.name}离群值：${fmtFull(params.value[1])}`]);
        const value = params.value.length === 6 ? params.value.slice(1) : params.value;
        const [min, q1, median, q3, max] = value;
        return tip([
          String(params.name),
          `最小值：${fmt(min)}`,
          `下四分位数：${fmt(q1)}`,
          `中位数：${fmt(median)}`,
          `上四分位数：${fmt(q3)}`,
          `最大值：${fmt(max)}`,
        ]);
      },
    },
    grid: baseGrid(categories.length > 8, yName),
    xAxis: categoryAxis(xName, categories),
    yAxis: valueAxis(yName, true, 'end'),
    series,
  };
  let note = '箱体为上下四分位数，中线为中位数，须线以外的点是离群值。';
  if (ignored.length) note = `箱线图只使用「${yCol}」，未画入${ignored.join('、')}。${note}`;
  return { option, note, summary: summaries };
}
