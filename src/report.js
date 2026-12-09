import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { buildChartModel } from './charts.js';
import { distinctCount } from './columns.js';
import { buildConclusions } from './conclusions.js';
import echarts from './echarts.js';
import { CHART_LABELS, fmt } from './format.js';
import { numericStats } from './stats.js';

export async function exportReport({ rows, allCount, columns, kinds, source, filterText, charts, colors }) {
  const stage = document.createElement('div');
  stage.className = 'report-stage';
  document.body.append(stage);
  try {
    const blocks = await reportBlocks({ rows, allCount, columns, kinds, source, filterText, charts, colors });
    const pages = paginate(blocks);
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let index = 0; index < pages.length; index += 1) {
      const page = pages[index];
      stage.append(page);
      const canvas = await html2canvas(page, {
        backgroundColor: '#ffffff',
        scale: 2,
        width: 794,
        height: 1123,
        windowWidth: 900,
      });
      if (index) pdf.addPage();
      pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, 210, 297);
      page.remove();
    }
    return pdf.output('blob');
  } finally {
    stage.remove();
  }
}

async function reportBlocks({ rows, allCount, columns, kinds, source, filterText, charts, colors }) {
  const blocks = [];
  const intro = document.createElement('div');
  intro.append(
    textEl('h1', '数据分析报告'),
    textEl('p', '中国石油大学（华东）理学院 · 数据分析小助手'),
    textEl('p', `数据来源：${source}`),
    textEl('p', `筛选：${filterText}`),
    textEl('p', `当前${rows.length}行，原始数据${allCount}行、${columns.length}列。`),
    textEl('p', `生成日期：${todayText()}`),
    textEl('p', '结论由固定规则从当前数据计算，没有调用人工智能。表格只在这台设备上处理。'),
  );
  blocks.push(intro);

  blocks.push(textEl('h2', '描述统计'));
  const numeric = columns.filter((col) => kinds[col] === 'numeric');
  const others = columns.filter((col) => kinds[col] !== 'numeric');
  if (numeric.length) {
    const table = document.createElement('table');
    table.append(tableRow(['列', '均值', '中位数', '最小值', '最大值', '缺失'], 'th'));
    for (const col of numeric) {
      const stats = numericStats(rows, col);
      table.append(tableRow([col, fmt(stats.mean), fmt(stats.median), fmt(stats.min), fmt(stats.max), `${stats.missing}条`]));
    }
    const wrap = document.createElement('div');
    wrap.append(table);
    blocks.push(wrap);
  } else {
    blocks.push(textEl('p', '没有数值列。'));
  }
  if (others.length) {
    blocks.push(textEl('p', others.map((col) => `${col}：${distinctCount(rows, col)}个不同值`).join('；')));
  }

  blocks.push(textEl('h2', '分析结论'));
  for (const item of buildConclusions(rows, columns, kinds)) {
    blocks.push(textEl('p', `${item.rule}：${item.text}`));
  }

  blocks.push(textEl('h2', '图表'));
  if (!charts.length) blocks.push(textEl('p', '这次没有可导出的图表。'));
  for (const chart of charts) {
    const label = CHART_LABELS[chart.chartType] || '图表';
    const model = buildChartModel({ rows, xCol: chart.xCol, yCols: chart.yCols, chartType: chart.chartType, colors });
    if (model.error) {
      blocks.push(textEl('p', `${label}「${chart.title}」无法绘制：${model.error}`));
      continue;
    }
    const url = await renderChartUrl(model);
    const figure = document.createElement('div');
    const heading = textEl('p', `${label}：${chart.title}`);
    heading.className = 'report-chart-title';
    const image = document.createElement('img');
    image.src = url;
    image.alt = chart.title;
    image.className = 'report-chart';
    figure.append(heading, image);
    blocks.push(figure);
    if (model.note) blocks.push(textEl('p', model.note));
    for (const line of model.summary || []) blocks.push(textEl('p', line));
  }
  return blocks;
}

function paginate(blocks) {
  const measure = document.createElement('div');
  measure.style.cssText = 'position:fixed;left:0;top:0;width:706px;z-index:1;pointer-events:none;';
  document.body.append(measure);
  const heights = blocks.map((block) => {
    measure.append(block);
    return block.offsetHeight + 12;
  });
  measure.remove();

  const maxHeight = 1000;
  const groups = [];
  let current = [];
  let used = 0;
  blocks.forEach((block, index) => {
    if (current.length && used + heights[index] > maxHeight) {
      groups.push(current);
      current = [block];
      used = heights[index];
    } else {
      current.push(block);
      used += heights[index];
    }
  });
  if (current.length) groups.push(current);

  return groups.map((group, index) => {
    const page = document.createElement('section');
    page.className = 'report-page';
    const body = document.createElement('div');
    body.className = 'report-body';
    body.append(...group);
    const footer = document.createElement('footer');
    footer.textContent = `数据分析小助手 · 第${index + 1}页/共${groups.length}页`;
    page.append(body, footer);
    return page;
  });
}

async function renderChartUrl(model) {
  const host = document.createElement('div');
  host.style.cssText = 'width:680px;height:340px;position:fixed;left:0;top:0;z-index:1;pointer-events:none;';
  document.body.append(host);
  const chart = echarts.init(host, null, { renderer: 'canvas', width: 680, height: 340 });
  try {
    model.option.animation = false;
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };
      chart.on('finished', finish);
      chart.setOption(model.option, { notMerge: true });
      setTimeout(finish, 400);
    });
    return chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' });
  } finally {
    chart.dispose();
    host.remove();
  }
}

function textEl(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function tableRow(cells, tag = 'td') {
  const row = document.createElement('tr');
  for (const cell of cells) {
    const node = document.createElement(tag);
    node.textContent = cell;
    row.append(node);
  }
  return row;
}

function todayText() {
  const date = new Date();
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}
