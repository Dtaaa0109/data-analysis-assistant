import { axisLabel, figureCaption } from './axis.js';
import { buildChartModel } from './charts.js';
import { defaultSelection, distinctCount, distinctValues, filterableColumns, inferKinds, isTemporalColumn, kindLabel } from './columns.js';
import { buildConclusions } from './conclusions.js';
import echarts from './echarts.js';
import { FEEDBACK_URL } from './feedback.js';
import { autoTitle, CHART_LABELS, fmt, fmtFull, FONT } from './format.js';
import { PALETTES, paletteById } from './palettes.js';
import { parseArrayBuffer } from './parse.js';
import { recommend } from './recommend.js';
import { exportReport } from './report.js';
import { getSampleRows, SAMPLE_COLUMNS, SAMPLE_META } from './sample.js';
import { deliverPdf, deliverPng, showNotice } from './save.js';
import { numericStats } from './stats.js';

const state = {
  rows: [],
  columns: [],
  kinds: Object.create(null),
  notes: [],
  meta: null,
  xCol: '',
  yCols: [],
  chartType: 'bar',
  title: '',
  titleTouched: false,
  typeTouched: false,
  palette: 'academic',
  reportMode: false,
  xTitle: '',
  xUnit: '',
  yTitle: '',
  yUnit: '',
  caption: '',
  filterCol: '',
  filterValue: '',
  dashboard: [],
  chartError: '',
};

const ui = {};
let mainChart = null;
let dashCharts = [];

const app = document.querySelector('#app');
app.append(buildPage());
bindUploader();
ui.workspace.hidden = true;

function buildPage() {
  const wrap = el('div', { class: 'wrap' });
  wrap.append(buildHero(), buildUploader(), buildWorkspace(), buildRules(), el('p', { class: 'foot', text: '数据分析小助手 · 供中国石油大学（华东）理学院师生在本地使用' }));
  document.body.append(buildFeedback());
  return wrap;
}

function buildHero() {
  const hero = el('header', { class: 'hero' });
  const mark = el('div', { class: 'mark' });
  mark.innerHTML = '<svg viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="8" fill="#0e4d6c"/><rect x="6" y="17" width="5" height="9" fill="#fff"/><rect x="13.5" y="11" width="5" height="15" fill="#fff"/><rect x="21" y="7" width="5" height="19" fill="#fff"/></svg>';
  const text = el('div');
  text.append(
    el('p', { class: 'eyebrow', text: '中国石油大学（华东）理学院' }),
    el('h1', { text: '数据分析小助手' }),
    el('p', { class: 'lede', text: '把成绩表或实验记录拖进来，就能看到统计、图表和文字结论。计算全在本机完成，数据不会上传。' }),
  );
  hero.append(mark, text);
  return hero;
}

function buildFeedback() {
  const button = el('button', { type: 'button', class: 'feedback', id: 'feedback', text: '反馈' });
  button.addEventListener('click', () => {
    if (!FEEDBACK_URL) {
      showNotice('反馈问卷链接尚未设置。');
      return;
    }
    window.open(FEEDBACK_URL, '_blank', 'noopener,noreferrer');
  });
  return button;
}

function buildUploader() {
  const card = el('section', { class: 'card', id: 'landing' });
  const tryRow = el('div', { class: 'try-row' });
  tryRow.append(
    el('button', { type: 'button', id: 'sample', text: '先试一下' }),
    el('p', { class: 'hint', text: '内置示例不是真实学生记录。' }),
  );
  const zone = el('label', { class: 'dropzone', id: 'dropzone' });
  const input = el('input', { id: 'file', type: 'file', accept: '.xlsx,.xls,.csv,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  input.className = 'file-hit';
  zone.append(
    input,
    el('p', { text: '点这里选择Excel或CSV，也可以把文件拖进来' }),
    el('p', { class: 'hint', text: '支持xlsx、xls、csv。手机上点此区域即可选择。默认第1行是表头。' }),
  );
  const actions = el('div', { class: 'upload-actions' });
  actions.append(
    el('a', { class: 'linkish', href: './samples/示例数据.csv', download: '示例数据.csv', text: '下载示例CSV' }),
    el('a', { class: 'linkish', href: './samples/示例数据.xlsx', download: '示例数据.xlsx', text: '下载示例Excel' }),
  );
  const caps = el('ul', { class: 'capabilities' });
  ['自动给出均值、中位数、最大值、最小值和缺失条数', '柱状图、折线图、饼图、散点图和箱线图', '按固定规则生成结论，并可导出报告'].forEach((item) => {
    caps.append(el('li', { text: item }));
  });
  card.append(
    tryRow,
    zone,
    actions,
    caps,
    el('p', { class: 'privacy', text: '表格只在这台设备的浏览器里解析，不会上传到服务器。' }),
    el('p', { class: 'error', id: 'upload-error', role: 'alert' }),
  );
  ui.dropzone = zone;
  ui.file = input;
  ui.error = card.querySelector('#upload-error');
  ui.sample = card.querySelector('#sample');
  return card;
}

function buildWorkspace() {
  const workspace = el('div', { id: 'workspace' });
  ui.workspace = workspace;
  workspace.append(buildOverview(), buildConclusionsCard(), buildBuilder(), buildDashboard(), buildPreview());
  return workspace;
}

function buildOverview() {
  const card = el('section', { class: 'card section' });
  const line = el('div', { class: 'meta-line' });
  ui.metaName = el('h2', { text: '' });
  ui.badge = el('span', { class: 'badge', text: '示例数据' });
  line.append(ui.metaName, ui.badge);
  ui.metaDesc = el('p', { class: 'hint', text: '' });
  ui.metaCount = el('p', { text: '' });
  ui.metaNotes = el('p', { class: 'meta-notes', text: '' });
  const filters = el('div', { class: 'filters' });
  ui.filterCol = el('select', { id: 'filter-col' });
  ui.filterValue = el('select', { id: 'filter-value' });
  filters.append(labeled('筛选列', ui.filterCol), labeled('筛选值', ui.filterValue));
  ui.statGrid = el('div', { class: 'stat-grid', id: 'stat-grid' });
  ui.distinct = el('div', { class: 'distinct', id: 'distinct-list' });
  card.append(line, ui.metaDesc, ui.metaCount, ui.metaNotes, filters, el('p', { class: 'hint', text: '切换筛选项后，统计、图表、结论和报告都会改用这一子集。' }), ui.statGrid, ui.distinct);
  ui.filterCol.addEventListener('change', () => {
    state.filterCol = ui.filterCol.value;
    state.filterValue = '';
    fillFilterValues();
    refreshFiltered();
  });
  ui.filterValue.addEventListener('change', () => {
    state.filterValue = ui.filterValue.value;
    refreshFiltered();
  });
  return card;
}

function buildConclusionsCard() {
  const card = el('section', { class: 'card section' });
  card.append(
    el('h2', { text: '分析结论' }),
    el('p', { class: 'hint', text: '下面的句子由固定规则计算，不是人工智能生成。' }),
  );
  ui.conclusions = el('ul', { class: 'conclusion-list', id: 'conclusions' });
  card.append(ui.conclusions);
  return card;
}

function buildBuilder() {
  const card = el('section', { class: 'card section', id: 'builder' });
  ui.builder = card;
  card.append(el('h2', { text: '当前图表' }));
  const fields = el('div', { class: 'field-row' });
  ui.xSelect = el('select', { id: 'x-col' });
  ui.title = el('input', { id: 'title', type: 'text', maxlength: '48' });
  fields.append(labeled('横轴', ui.xSelect), labeled('图表标题', ui.title));
  card.append(fields, el('p', { class: 'hint', text: '数值列' }));
  ui.yBox = el('div', { class: 'checks', id: 'y-box' });
  ui.typeSwitch = el('div', { class: 'type-switch', role: 'group', 'aria-label': '图表类型' });
  ui.typeButtons = [];
  Object.entries(CHART_LABELS).forEach(([type, label]) => {
    const button = el('button', { type: 'button', text: label, 'data-type': type });
    button.addEventListener('click', () => {
      state.chartType = type;
      state.typeTouched = true;
      syncTypeButtons();
      onSelectionChange();
    });
    ui.typeSwitch.append(button);
    ui.typeButtons.push(button);
  });
  ui.paletteSwitch = el('div', { class: 'type-switch', role: 'group', 'aria-label': '配色' });
  PALETTES.forEach((item) => {
    const button = el('button', { type: 'button', class: 'ghost', text: item.label, 'data-palette': item.id });
    button.addEventListener('click', () => {
      state.palette = item.id;
      syncPaletteButtons();
      renderChart();
      renderDashboard();
    });
    ui.paletteSwitch.append(button);
  });
  ui.reportToggle = el('button', { type: 'button', id: 'report-mode', text: '报告模式' });
  ui.reportFields = el('div', { class: 'report-fields', id: 'report-fields' });
  ui.xTitle = el('input', { id: 'x-title', type: 'text', maxlength: '24' });
  ui.xUnit = el('input', { id: 'x-unit', type: 'text', maxlength: '12' });
  ui.yTitle = el('input', { id: 'y-title', type: 'text', maxlength: '24' });
  ui.yUnit = el('input', { id: 'y-unit', type: 'text', maxlength: '12' });
  ui.caption = el('input', { id: 'caption', type: 'text', maxlength: '48' });
  ui.reportFields.append(
    labeled('横轴标题', ui.xTitle),
    labeled('横轴单位', ui.xUnit),
    labeled('纵轴标题', ui.yTitle),
    labeled('纵轴单位', ui.yUnit),
    labeled('图题', ui.caption),
  );
  ui.figureBtn = el('button', { type: 'button', id: 'figure-btn', text: '导出报告图' });
  ui.reportHint = el('p', { class: 'hint', id: 'report-hint', text: '坐标轴写成「时间/s」这种样式，图题放在图的下方。' });
  const recommendBox = el('div', { class: 'recommend', id: 'recommend' });
  ui.recommendText = el('p', { id: 'recommend-text', text: '' });
  ui.applyRecommend = el('button', { type: 'button', class: 'ghost', id: 'apply-recommend', text: '改用此图' });
  recommendBox.append(ui.recommendText, ui.applyRecommend);
  const toolbar = el('div', { class: 'toolbar' });
  ui.addDash = el('button', { type: 'button', id: 'add-dash', text: '加入看板' });
  ui.pngBtn = el('button', { type: 'button', class: 'ghost', id: 'png-btn', text: '下载图片' });
  ui.reportBtn = el('button', { type: 'button', class: 'ghost', id: 'report-btn', text: '导出分析报告' });
  toolbar.append(ui.addDash, ui.pngBtn, ui.reportBtn);
  ui.chartHost = el('div', { id: 'chart-host' });
  ui.figureCaption = el('p', { class: 'figure-caption', id: 'figure-caption' });
  ui.chartNote = el('p', { class: 'chart-note', id: 'chart-note' });
  ui.summary = el('div', { class: 'summary', id: 'plot-summary' });
  card.append(ui.yBox, ui.typeSwitch, ui.paletteSwitch, ui.reportToggle, ui.reportFields, ui.reportHint, ui.figureBtn, recommendBox, toolbar, ui.chartHost, ui.figureCaption, ui.chartNote, ui.summary);
  ui.reportFields.hidden = true;
  ui.reportHint.hidden = true;
  ui.figureBtn.hidden = true;
  ui.figureCaption.hidden = true;

  ui.xSelect.addEventListener('change', () => {
    state.xCol = ui.xSelect.value;
    renderYChecks();
    onSelectionChange();
  });
  ui.title.addEventListener('input', () => {
    state.titleTouched = true;
    state.title = ui.title.value.trim() || '未命名图表';
  });
  ui.applyRecommend.addEventListener('click', () => {
    if (!state.recommend) return;
    state.chartType = state.recommend.type;
    state.typeTouched = true;
    syncTypeButtons();
    onSelectionChange();
  });
  ui.reportToggle.addEventListener('click', () => {
    state.reportMode = !state.reportMode;
    if (state.reportMode) fillReportDefaults();
    syncReportMode();
    renderChart();
  });
  [ui.xTitle, ui.xUnit, ui.yTitle, ui.yUnit, ui.caption].forEach((input) => {
    input.addEventListener('input', () => {
      state.xTitle = ui.xTitle.value;
      state.xUnit = ui.xUnit.value;
      state.yTitle = ui.yTitle.value;
      state.yUnit = ui.yUnit.value;
      state.caption = ui.caption.value;
      renderChart();
    });
  });
  ui.figureBtn.addEventListener('click', exportFigure);
  ui.addDash.addEventListener('click', addDashboard);
  ui.pngBtn.addEventListener('click', () => {
    if (state.reportMode) exportFigure();
    else if (mainChart) downloadPlainPng(mainChart, state.title || '未命名图表');
  });
  ui.reportBtn.addEventListener('click', onReport);
  syncPaletteButtons();
  syncReportMode();
  return card;
}

function buildDashboard() {
  const card = el('section', { class: 'card section', id: 'dashboard' });
  const head = el('div', { class: 'section-head' });
  head.append(el('h2', { text: '分析看板' }));
  ui.clearDash = el('button', { type: 'button', class: 'ghost', id: 'clear-dash', text: '清空看板' });
  head.append(ui.clearDash);
  ui.dashStatus = el('p', { class: 'status', id: 'dash-status' });
  ui.dashEmpty = el('p', { class: 'hint', id: 'dash-empty', text: '还没有图表。在上方调好一张图后，点「加入看板」。' });
  ui.dashGrid = el('div', { class: 'dash-grid', id: 'dash-grid' });
  card.append(head, el('p', { class: 'hint', text: '看板可以同时留下多张图。筛选会作用到每一张。' }), ui.dashStatus, ui.dashEmpty, ui.dashGrid);
  ui.clearDash.addEventListener('click', () => {
    state.dashboard = [];
    ui.dashStatus.textContent = '';
    renderDashboard();
  });
  return card;
}

function buildPreview() {
  const card = el('section', { class: 'card section' });
  card.append(el('h2', { text: '数据预览' }));
  ui.tableNote = el('p', { class: 'table-note', id: 'table-note' });
  ui.tableWrap = el('div', { class: 'table-wrap', id: 'table-wrap' });
  card.append(ui.tableNote, ui.tableWrap);
  return card;
}

function buildRules() {
  const details = el('details', { class: 'card rules section' });
  details.append(el('summary', { text: '这些结论是如何算出来的' }));
  const body = el('div');
  body.append(
    el('h3', { text: '数据不出浏览器' }),
    el('p', { text: 'Excel用本地解析库读取，CSV在浏览器里解码。计算过程不访问网络，也不调用人工智能。' }),
    el('h3', { text: '描述统计' }),
    el('p', { text: '空单元格、横线、NA和「缺失」不参与计算。非空单元格里至少80%能解析成数字，才把这一列当作数值列。均值是有效数值的算术平均。中位数在排序后取中间；个数为偶数时取中间两数的平均。标准差的分母是有效个数减1。变异系数达到0.25记为离散程度较大，不超过0.08记为数值较为集中。' }),
    el('p', { text: '默认第1行是表头。如果第1行只有1个标题、第2行才是多列表头，就自动跳过标题行。' }),
    el('h3', { text: '图表建议' }),
    el('p', { text: '两个数值列对数值列：散点图。横轴是日期、时间、周次、序号，或者取值像「第1周」「3月」：折线图。横轴是类别：柱状图。箱线图和饼图可以手动切换。' }),
    el('h3', { text: '图形怎么汇总' }),
    el('p', { text: '柱状图和折线图在同一类别有多行时取均值。饼图取合计后再算占比，只画第1个数值列。散点图一行一个点，横轴必须是数值。箱线图按类别分组，只画第1个数值列。四分位数用Tukey方法：先取中位数，个数为奇数时中位数不进入上下半区，再对半区取中位数。须线延伸到1.5倍四分位距之内的最远点，外面的点标成离群值。' }),
    el('h3', { text: '文字结论' }),
    el('p', { text: '分组时优先使用名称里带班级、组别、小组、类别、项目、课程的列，写出均值最高和最低的组。趋势把时间点排序后分成前后两半，时间点个数为奇数时不计入正中间的一点；两半均值的差不超过全距的5%，就记为基本平稳。相关使用皮尔逊相关系数，至少5对有效数据才写出，最多写3对；绝对值达到0.7为较强，达到0.4为中等，低于0.2不单独列出。' }),
  );
  details.append(body);
  return details;
}

function bindUploader() {
  ui.sample.addEventListener('click', loadSample);
  ui.dropzone.addEventListener('dragover', (event) => {
    event.preventDefault();
    ui.dropzone.classList.add('is-over');
  });
  ui.dropzone.addEventListener('dragleave', () => ui.dropzone.classList.remove('is-over'));
  ui.dropzone.addEventListener('drop', (event) => {
    event.preventDefault();
    ui.dropzone.classList.remove('is-over');
    const file = event.dataTransfer?.files?.[0];
    if (file) loadFile(file);
  });
  ui.file.addEventListener('change', () => {
    const file = ui.file.files?.[0];
    ui.file.value = '';
    if (file) loadFile(file);
  });
  window.addEventListener('dragover', (event) => event.preventDefault());
  window.addEventListener('drop', (event) => event.preventDefault());
  window.addEventListener('resize', resizeCharts);
  if (typeof ResizeObserver !== 'undefined') {
    const observer = new ResizeObserver(() => resizeCharts());
    observer.observe(document.body);
  }
}

function loadSample() {
  const rows = getSampleRows().map((row) => ({ ...row }));
  applyData(
    { columns: [...SAMPLE_COLUMNS], rows, kinds: inferKinds(SAMPLE_COLUMNS, rows), notes: [] },
    { ...SAMPLE_META },
  );
}

function loadFile(file) {
  const name = file.name || '未命名';
  const ext = name.split('.').pop().toLowerCase();
  if (!['xlsx', 'xls', 'csv'].includes(ext)) {
    ui.error.textContent = '暂不支持该文件类型，请上传xlsx、xls或csv文件。';
    return;
  }
  if (!file.size) {
    ui.error.textContent = '文件是空的，没有可分析的数据。';
    return;
  }
  if (file.size > 20 * 1024 * 1024) {
    ui.error.textContent = '文件超过20MB，请先把表格缩小再试。';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const result = parseArrayBuffer(reader.result, name);
    if (result.error) {
      ui.error.textContent = result.error;
      return;
    }
    applyData(result, { name, isSample: false, description: '' });
  };
  reader.onerror = () => {
    ui.error.textContent = '无法读取这个文件，请确认它是未损坏的Excel或CSV。';
  };
  reader.readAsArrayBuffer(file);
}

function applyData(result, meta) {
  state.rows = result.rows;
  state.columns = result.columns;
  state.kinds = result.kinds;
  state.notes = result.notes || [];
  state.meta = meta;
  state.filterCol = '';
  state.filterValue = '';
  state.dashboard = [];
  state.titleTouched = false;
  state.typeTouched = false;
  const selection = defaultSelection(result.columns, result.kinds, result.rows);
  state.xCol = selection.xCol;
  state.yCols = [...selection.yCols];
  const suggestion = recommend({ kinds: state.kinds, rows: state.rows, xCol: state.xCol, yCols: state.yCols });
  state.chartType = suggestion?.type || 'bar';
  state.title = autoTitle(state.chartType, state.xCol, state.yCols);
  ui.error.textContent = '';
  ui.dashStatus.textContent = '';
  ui.workspace.hidden = false;
  renderFilter();
  renderMeta();
  renderStats();
  renderConclusionList();
  renderControls();
  renderTable();
  renderDashboard();
  requestAnimationFrame(() => {
    renderChart();
    resizeCharts();
  });
}

function currentRows() {
  if (!state.filterCol || state.filterValue === '') return state.rows;
  return state.rows.filter((row) => String(row[state.filterCol] ?? '') === state.filterValue);
}

function refreshFiltered() {
  renderMeta();
  renderStats();
  renderConclusionList();
  updateRecommend();
  renderChart();
  renderDashboard();
  renderTable();
}

function renderMeta() {
  const rows = currentRows();
  ui.metaName.textContent = state.meta?.name || '';
  ui.badge.hidden = !state.meta?.isSample;
  ui.metaDesc.textContent = state.meta?.description || '';
  ui.metaCount.textContent = state.filterCol && state.filterValue
    ? `筛选后${rows.length}行（全部${state.rows.length}行）`
    : `全部${state.rows.length}行、${state.columns.length}列`;
  ui.metaNotes.textContent = state.notes.join('；');
}

function renderFilter() {
  const columns = filterableColumns(state.columns, state.kinds, state.rows);
  ui.filterCol.replaceChildren(option('', '不筛选'));
  columns.forEach((col) => ui.filterCol.append(option(col, `${col}（${kindLabel(col, state.kinds[col], state.rows)}）`)));
  if (!columns.includes(state.filterCol)) state.filterCol = '';
  ui.filterCol.value = state.filterCol;
  fillFilterValues();
}

function fillFilterValues() {
  const previous = state.filterValue;
  const values = state.filterCol
    ? distinctValues(state.rows, state.filterCol).map((value) => String(value)).sort((a, b) => a.localeCompare(b, 'zh-CN', { numeric: true }))
    : [];
  ui.filterValue.replaceChildren(option('', '全部'));
  values.forEach((value) => ui.filterValue.append(option(value, value)));
  state.filterValue = values.includes(previous) ? previous : '';
  ui.filterValue.value = state.filterValue;
}

function renderStats() {
  const rows = currentRows();
  ui.statGrid.replaceChildren();
  const numeric = state.columns.filter((col) => state.kinds[col] === 'numeric');
  if (!rows.length) {
    ui.statGrid.append(el('p', { text: '当前筛选条件下没有数据。' }));
  } else {
    numeric.forEach((col) => {
      const stats = numericStats(rows, col);
      const card = el('article', { class: 'stat-card' });
      card.dataset.col = col;
      const list = el('dl');
      [['均值', fmt(stats.mean)], ['中位数', fmt(stats.median)], ['最大值', fmt(stats.max)], ['最小值', fmt(stats.min)], ['缺失', `${stats.missing}条`]].forEach(([label, value]) => {
        list.append(el('dt', { text: label }), el('dd', { text: value }));
      });
      card.append(el('h3', { text: col }), list);
      ui.statGrid.append(card);
    });
  }
  ui.distinct.replaceChildren();
  state.columns.filter((col) => state.kinds[col] !== 'numeric').forEach((col) => {
    const chip = el('span', { class: 'chip', text: `${col}：${distinctCount(rows, col)}个不同值` });
    chip.dataset.col = col;
    ui.distinct.append(chip);
  });
}

function renderConclusionList() {
  ui.conclusions.replaceChildren();
  buildConclusions(currentRows(), state.columns, state.kinds).forEach((item) => {
    const row = el('li');
    row.append(el('span', { class: 'rule-name', text: item.rule }), el('span', { class: 'rule-text', text: item.text }));
    ui.conclusions.append(row);
  });
}

function renderControls() {
  ui.xSelect.replaceChildren();
  state.columns.forEach((col) => ui.xSelect.append(option(col, `${col}（${kindLabel(col, state.kinds[col], state.rows)}）`)));
  if (state.columns.includes(state.xCol)) ui.xSelect.value = state.xCol;
  renderYChecks();
  if (!state.titleTouched) state.title = autoTitle(state.chartType, state.xCol, state.yCols);
  ui.title.value = state.title;
  syncTypeButtons();
  updateRecommend();
}

function renderYChecks() {
  const choices = state.columns.filter((col) => state.kinds[col] === 'numeric' && col !== state.xCol);
  state.yCols = state.yCols.filter((col) => choices.includes(col));
  if (!state.yCols.length) {
    const preferred = choices.find((col) => !isTemporalColumn(col, state.kinds[col], state.rows)) || choices[0];
    if (preferred) state.yCols = [preferred];
  }
  ui.yBox.replaceChildren();
  if (!choices.length) {
    ui.yBox.append(el('p', { text: '没有可选的数值列。请换一个横轴。' }));
    return;
  }
  choices.forEach((col) => {
    const label = el('label', { class: state.yCols.includes(col) ? 'check is-on' : 'check' });
    const input = el('input', { type: 'checkbox', value: col });
    input.checked = state.yCols.includes(col);
    input.addEventListener('change', () => {
      state.yCols = input.checked ? [...state.yCols, col] : state.yCols.filter((item) => item !== col);
      label.className = input.checked ? 'check is-on' : 'check';
      onSelectionChange();
    });
    label.append(input, el('span', { text: col }));
    ui.yBox.append(label);
  });
}

function onSelectionChange() {
  state.recommend = recommend({ kinds: state.kinds, rows: currentRows(), xCol: state.xCol, yCols: state.yCols });
  if (!state.typeTouched && state.recommend) state.chartType = state.recommend.type;
  if (!state.titleTouched) {
    state.title = autoTitle(state.chartType, state.xCol, state.yCols);
    ui.title.value = state.title;
  }
  syncTypeButtons();
  paintRecommend();
  if (state.reportMode) fillReportDefaults(false);
  renderChart();
}

function updateRecommend() {
  state.recommend = recommend({ kinds: state.kinds, rows: currentRows(), xCol: state.xCol, yCols: state.yCols });
  paintRecommend();
}

function paintRecommend() {
  if (!state.recommend) {
    ui.recommendText.textContent = '请选择横轴和数值列。';
    ui.applyRecommend.hidden = true;
    return;
  }
  const label = CHART_LABELS[state.recommend.type];
  const same = state.recommend.type === state.chartType;
  ui.recommendText.textContent = same ? `当前已是建议的${label}。${state.recommend.text}` : `建议改用${label}。${state.recommend.text}`;
  ui.applyRecommend.hidden = same;
  ui.applyRecommend.textContent = `改用${label}`;
}

function syncPaletteButtons() {
  ui.paletteSwitch.querySelectorAll('button').forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.palette === state.palette ? 'true' : 'false');
  });
}

function fillReportDefaults(overwriteEmptyOnly = true) {
  if (!overwriteEmptyOnly || !state.xTitle) state.xTitle = state.xTitle || state.xCol;
  if ((!overwriteEmptyOnly || !state.yTitle) && state.yCols.length === 1) state.yTitle = state.yTitle || state.yCols[0];
  if (!overwriteEmptyOnly || !state.caption) state.caption = state.caption || state.title;
  ui.xTitle.value = state.xTitle;
  ui.xUnit.value = state.xUnit;
  ui.yTitle.value = state.yTitle;
  ui.yUnit.value = state.yUnit;
  ui.caption.value = state.caption;
}

function syncReportMode() {
  ui.reportToggle.setAttribute('aria-pressed', state.reportMode ? 'true' : 'false');
  ui.reportFields.hidden = !state.reportMode;
  ui.reportHint.hidden = !state.reportMode;
  ui.figureBtn.hidden = !state.reportMode;
  ui.reportHint.textContent = state.chartType === 'pie'
    ? '饼图没有坐标轴，图题仍会放在图的下方。'
    : '坐标轴写成「时间/s」这种样式，图题放在图的下方。';
}

function currentModel(rows = currentRows()) {
  const named = state.reportMode;
  return buildChartModel({
    rows,
    xCol: state.xCol,
    yCols: state.yCols,
    chartType: state.chartType,
    colors: paletteById(state.palette).colors,
    xAxisName: named ? axisLabel(state.xTitle, state.xUnit) : '',
    yAxisName: named ? axisLabel(state.yTitle, state.yUnit) : '',
  });
}

function syncTypeButtons() {
  ui.typeButtons.forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.type === state.chartType ? 'true' : 'false');
  });
}

function renderChart() {
  const model = currentModel();
  const caption = state.reportMode ? figureCaption(state.caption) : '';
  ui.figureCaption.hidden = !caption;
  ui.figureCaption.textContent = caption;
  syncReportMode();
  state.chartError = model.error || '';
  ui.chartNote.textContent = model.error || model.note || '';
  ui.chartNote.classList.toggle('is-error', Boolean(model.error));
  ui.summary.replaceChildren(...(model.summary || []).map((line) => el('p', { text: line })));
  ui.addDash.disabled = Boolean(model.error);
  ui.pngBtn.disabled = Boolean(model.error);
  if (model.error) {
    mainChart?.dispose();
    mainChart = null;
    ui.chartHost.replaceChildren(el('p', { class: 'chart-empty', text: model.error }));
    return;
  }
  let canvas = ui.chartHost.querySelector('.chart-canvas');
  if (!canvas || !mainChart) {
    mainChart?.dispose();
    canvas = el('div', { class: 'chart-canvas' });
    ui.chartHost.replaceChildren(canvas);
    mainChart = echarts.init(canvas);
  }
  mainChart.setOption(model.option, { notMerge: true });
  requestAnimationFrame(() => mainChart?.resize());
}

function renderDashboard() {
  dashCharts.forEach((chart) => chart.dispose());
  dashCharts = [];
  ui.dashGrid.replaceChildren();
  ui.clearDash.disabled = !state.dashboard.length;
  ui.dashEmpty.hidden = state.dashboard.length > 0;
  const rows = currentRows();
  state.dashboard.forEach((item) => {
    const card = el('article', { class: 'dash-card' });
    const head = el('div', { class: 'dash-head' });
    head.append(el('h3', { text: item.title }), el('span', { class: 'type-badge', text: CHART_LABELS[item.chartType] || '' }));
    const model = buildChartModel({
      rows,
      xCol: item.xCol,
      yCols: item.yCols,
      chartType: item.chartType,
      colors: paletteById(state.palette).colors,
    });
    const host = el('div', { class: 'dash-canvas' });
    card.append(head);
    if (model.error) card.append(el('p', { class: 'chart-empty', text: model.error }));
    else card.append(host);
    const actions = el('div', { class: 'dash-actions' });
    const edit = el('button', { type: 'button', class: 'ghost', text: '编辑' });
    const save = el('button', { type: 'button', class: 'ghost', text: '下载图片' });
    const remove = el('button', { type: 'button', class: 'ghost', text: '移除' });
    save.disabled = Boolean(model.error);
    edit.addEventListener('click', () => loadCard(item));
    save.addEventListener('click', () => {
      if (host.__chart) downloadPlainPng(host.__chart, item.title);
    });
    remove.addEventListener('click', () => {
      state.dashboard = state.dashboard.filter((cardItem) => cardItem.id !== item.id);
      ui.dashStatus.textContent = '';
      renderDashboard();
    });
    actions.append(edit, save, remove);
    card.append(actions);
    ui.dashGrid.append(card);
    if (!model.error) {
      const chart = echarts.init(host);
      chart.setOption(model.option, { notMerge: true });
      host.__chart = chart;
      dashCharts.push(chart);
    }
  });
  requestAnimationFrame(() => resizeCharts());
}

function loadCard(item) {
  state.xCol = item.xCol;
  state.yCols = [...item.yCols];
  state.chartType = item.chartType;
  state.title = item.title;
  state.titleTouched = true;
  renderControls();
  renderChart();
  ui.builder.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function addDashboard() {
  if (state.chartError) return;
  if (state.dashboard.length >= 8) {
    ui.dashStatus.textContent = '看板最多放8张图，请先移除一张。';
    return;
  }
  const item = {
    id: crypto.randomUUID(),
    xCol: state.xCol,
    yCols: [...state.yCols],
    chartType: state.chartType,
    title: state.title || '未命名图表',
  };
  if (state.dashboard.some((card) => chartKey(card) === chartKey(item))) {
    ui.dashStatus.textContent = '看板里已经有这张图。';
    return;
  }
  state.dashboard.push(item);
  ui.dashStatus.textContent = '已加入看板。';
  renderDashboard();
}

function chartKey(item) {
  return `${item.chartType}|${item.xCol}|${item.yCols.join(',')}|${item.title}`;
}

function renderTable() {
  const rows = currentRows();
  const shown = rows.slice(0, 50);
  ui.tableNote.textContent = rows.length <= 50 ? `共${rows.length}行，以下为全部。` : `共${rows.length}行，仅预览前50行。`;
  const table = el('table');
  const head = el('tr');
  state.columns.forEach((col) => head.append(el('th', { text: col })));
  const body = el('tbody');
  shown.forEach((row) => {
    const line = el('tr');
    state.columns.forEach((col) => {
      const cell = el('td');
      const value = row[col];
      if (value == null || value === '') {
        cell.textContent = '空';
        cell.className = 'missing';
      } else if (typeof value === 'number') {
        cell.textContent = fmtFull(value);
        cell.className = 'num';
      } else cell.textContent = String(value);
      line.append(cell);
    });
    body.append(line);
  });
  table.append(el('thead', {}, head), body);
  ui.tableWrap.replaceChildren(table);
}

async function onReport() {
  if (!state.meta) return;
  ui.reportBtn.disabled = true;
  const previous = ui.reportBtn.textContent;
  ui.reportBtn.textContent = '正在生成报告…';
  const mask = el('div', { class: 'export-mask', text: '正在生成报告…' });
  document.body.append(mask);
  try {
    const current = {
      title: state.title || '未命名图表',
      xCol: state.xCol,
      yCols: [...state.yCols],
      chartType: state.chartType,
    };
    const charts = [current, ...state.dashboard.filter((item) => chartKey(item) !== chartKey(current))];
    const blob = await exportReport({
      rows: currentRows(),
      allCount: state.rows.length,
      columns: state.columns,
      kinds: state.kinds,
      source: state.meta.isSample ? '示例数据（不是真实学生记录）' : state.meta.name,
      filterText: state.filterCol && state.filterValue ? `${state.filterCol}为${state.filterValue}` : '未筛选',
      charts,
      colors: paletteById(state.palette).colors,
    });
    deliverPdf(blob, '数据分析报告.pdf');
  } catch (error) {
    console.error(error);
    showNotice('报告生成失败，请换一个较新的浏览器再试。');
  } finally {
    mask.remove();
    ui.reportBtn.disabled = false;
    ui.reportBtn.textContent = previous;
  }
}

function downloadPlainPng(chart, title) {
  const url = chart.getDataURL({ type: 'png', pixelRatio: 2, backgroundColor: '#ffffff' });
  deliverPng(url, `${safeFile(title)}.png`);
}

async function exportFigure() {
  if (state.chartError) return;
  const model = currentModel();
  if (model.error) return;
  const host = document.createElement('div');
  host.style.cssText = 'width:960px;height:560px;position:fixed;left:-1400px;top:0;';
  document.body.append(host);
  const chart = echarts.init(host, null, { renderer: 'canvas', width: 960, height: 560 });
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
      setTimeout(finish, 500);
    });
    const url = chart.getDataURL({ type: 'png', pixelRatio: 3, backgroundColor: '#ffffff' });
    const caption = figureCaption(state.caption);
    const composed = await composeCaption(url, caption);
    deliverPng(composed, `${safeFile(caption || state.title || '报告图')}.png`);
  } catch (error) {
    console.error(error);
    showNotice('图片生成失败，请换一个较新的浏览器再试。');
  } finally {
    chart.dispose();
    host.remove();
  }
}

function composeCaption(url, caption) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const extra = caption ? Math.round(image.width * 0.08) : 0;
      const canvas = document.createElement('canvas');
      canvas.width = image.width;
      canvas.height = image.height + extra;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0);
      if (caption) {
        ctx.fillStyle = '#1c2430';
        ctx.textAlign = 'center';
        let size = Math.max(28, Math.round(image.width / 40));
        ctx.font = `700 ${size}px ${FONT}`;
        while (ctx.measureText(caption).width > canvas.width * 0.9 && size > 24) {
          size -= 2;
          ctx.font = `700 ${size}px ${FONT}`;
        }
        ctx.fillText(caption, canvas.width / 2, image.height + extra * 0.62);
      }
      resolve(canvas.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('图片生成失败'));
    image.src = url;
  });
}

function resizeCharts() {
  mainChart?.resize();
  dashCharts.forEach((chart) => chart.resize());
}

function labeled(text, control) {
  const label = el('label', { class: 'field' });
  label.append(el('span', { text }), control);
  label.querySelector('span').textContent = text;
  return label;
}

function option(value, text) {
  const node = el('option', { value, text });
  return node;
}

function safeFile(name) {
  const cleaned = String(name || '').replace(/[\\/:*?"<>|]/g, '').trim();
  return cleaned || '图表';
}

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(props).forEach(([key, value]) => {
    if (value == null || value === false) return;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else node.setAttribute(key, value === true ? '' : String(value));
  });
  children.flat().forEach((child) => {
    if (child == null || child === false) return;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  });
  return node;
}
