import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as XLSX from '@e965/xlsx';
import { axisLabel, figureCaption } from '../src/axis.js';
import { buildChartModel } from '../src/charts.js';
import { defaultSelection, inferKinds } from '../src/columns.js';
import { buildConclusions } from '../src/conclusions.js';
import { parseArrayBuffer } from '../src/parse.js';
import { recommend } from '../src/recommend.js';
import { getSampleRows, SAMPLE_COLUMNS } from '../src/sample.js';
import { fiveNumber, numericStats, pearson } from '../src/stats.js';

function sampleBundle() {
  const rows = getSampleRows();
  const kinds = inferKinds(SAMPLE_COLUMNS, rows);
  return { rows, kinds, columns: SAMPLE_COLUMNS };
}

test('示例数据的高等数学统计', () => {
  const { rows } = sampleBundle();
  const stats = numericStats(rows, '高等数学');
  assert.equal(stats.count, 18);
  assert.equal(stats.missing, 0);
  assert.equal(stats.min, 65);
  assert.equal(stats.max, 88);
  assert.ok(Math.abs(stats.mean - 1348 / 18) < 1e-9);
  assert.equal(stats.median, 73.5);
  const physics = numericStats(rows, '大学物理');
  const lab = numericStats(rows, '实验得分');
  assert.equal(physics.missing, 1);
  assert.equal(physics.count, 17);
  assert.equal(lab.missing, 1);
  assert.equal(numericStats(rows, '周次').mean, 3.5);
});

test('箱线图五数概括', () => {
  const plain = fiveNumber([1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([plain.min, plain.q1, plain.median, plain.q3, plain.max], [1, 2.5, 4.5, 6.5, 8]);
  assert.deepEqual(plain.outliers, []);
  const tailed = fiveNumber([1, 2, 3, 4, 5, 6, 7, 8, 100]);
  assert.deepEqual([tailed.min, tailed.q1, tailed.median, tailed.q3, tailed.max], [1, 2.5, 5, 7.5, 8]);
  assert.deepEqual(tailed.outliers, [100]);
  const { rows } = sampleBundle();
  const classOne = fiveNumber(rows.filter((row) => row.班级 === '理科1班').map((row) => row.高等数学));
  assert.deepEqual([classOne.min, classOne.q1, classOne.median, classOne.q3, classOne.max], [78, 80, 83.5, 86, 88]);
});

test('类别横轴默认柱状图，时间轴默认折线图，两个数值列默认散点图', () => {
  const { rows, kinds, columns } = sampleBundle();
  const selected = defaultSelection(columns, kinds, rows);
  assert.equal(selected.xCol, '班级');
  assert.deepEqual(selected.yCols, ['高等数学']);
  const bars = recommend({ kinds, rows, xCol: '班级', yCols: ['高等数学'] });
  assert.equal(bars.type, 'bar');
  assert.match(bars.text, /柱状图/);
  const line = recommend({ kinds, rows, xCol: '周次', yCols: ['高等数学'] });
  assert.equal(line.type, 'line');
  assert.match(line.text, /折线图/);
  const scatter = recommend({ kinds, rows, xCol: '高等数学', yCols: ['大学物理'] });
  assert.equal(scatter.type, 'scatter');
  assert.match(scatter.text, /散点图/);
  const grouped = recommend({ kinds, rows, xCol: '班级', yCols: ['高等数学', '大学物理'] });
  assert.equal(grouped.type, 'bar');
});

test('带空格和单位的数字不会让整个文件失败', () => {
  const parsed = parseArrayBuffer(new TextEncoder().encode('长度,时间,备注\n12.5cm,3 s,理科1班\n  8 ,4s,保持文字\n'), '脏.csv');
  assert.equal(parsed.error, undefined);
  assert.equal(parsed.rows[0].长度, 12.5);
  assert.equal(parsed.rows[0].时间, 3);
  assert.equal(parsed.rows[0].备注, '理科1班');
  assert.equal(parsed.rows[1].长度, 8);
  assert.equal(parsed.rows[1].时间, 4);
  assert.match(parsed.notes.join(''), /单位/);
  assert.match(parsed.notes.join(''), /空格/);
});

test('结论包含分组极值、上升趋势和相关方向', () => {
  const { rows, kinds, columns } = sampleBundle();
  const text = buildConclusions(rows, columns, kinds).map((item) => item.text).join('\n');
  assert.match(text, /高等数学的均值为74\.89，中位数为73\.5，最小值为65，最大值为88，缺失0条/);
  assert.match(text, /大学物理的均值为.+，缺失1条/);
  assert.match(text, /按班级比较，高等数学均值最高的是理科1班（83\.17），最低的是理科3班（68\.17）/);
  assert.match(text, /按班级比较，大学物理均值最高的是理科2班（83\.33），最低的是理科3班（63\.2）/);
  assert.match(text, /高等数学前半段均值为72\.78，后半段均值为77，整体呈上升趋势/);
  const result = pearson(rows, '高等数学', '大学物理');
  assert.ok(result.r > 0);
  assert.match(text, /高等数学与大学物理呈.+正相关/);
});

test('报告图的坐标名和图题', () => {
  assert.equal(axisLabel('时间', 's'), '时间/s');
  assert.equal(axisLabel('温度', ''), '温度');
  assert.equal(figureCaption('各班级的高等数学均值'), '图1 各班级的高等数学均值');
  assert.equal(figureCaption('图2 对照'), '图2 对照');
  const { rows } = sampleBundle();
  const model = buildChartModel({
    rows,
    xCol: '周次',
    yCols: ['高等数学'],
    chartType: 'line',
    xAxisName: '时间/s',
    yAxisName: '高等数学/分',
  });
  assert.equal(model.option.xAxis.name, '时间/s');
  assert.equal(model.option.yAxis.name, '高等数学/分');
});

test('五种图使用的汇总数字正确', () => {
  const { rows } = sampleBundle();
  const bar = buildChartModel({ rows, xCol: '班级', yCols: ['高等数学'], chartType: 'bar' });
  assert.deepEqual(bar.option.series[0].data.map((value) => Math.round(value * 100) / 100), [83.17, 73.33, 68.17]);
  const line = buildChartModel({ rows, xCol: '周次', yCols: ['高等数学'], chartType: 'line' });
  assert.equal(Math.round(line.option.series[0].data[0] * 100) / 100, 71);
  assert.equal(line.option.xAxis.data[0], '1');
  const pieRows = [
    { 班级: '理科1班', 人数: 32 },
    { 班级: '理科2班', 人数: 28 },
    { 班级: '理科3班', 人数: 30 },
  ];
  const pie = buildChartModel({ rows: pieRows, xCol: '班级', yCols: ['人数'], chartType: 'pie' });
  assert.match(pie.summary[0], /理科1班：32（35\.56%）/);
  assert.match(pie.summary[0], /理科2班：28（31\.11%）/);
  const scatter = buildChartModel({ rows, xCol: '高等数学', yCols: ['大学物理'], chartType: 'scatter' });
  assert.equal(scatter.option.series[0].data.length, 17);
  const box = buildChartModel({ rows, xCol: '班级', yCols: ['高等数学'], chartType: 'box' });
  assert.deepEqual(box.option.series[0].data[0], [78, 80, 83.5, 86, 88]);
});

test('CSV、xlsx、空文件、无数值列和标题行', () => {
  const { rows } = sampleBundle();
  const csv = `\uFEFF${SAMPLE_COLUMNS.join(',')}\n${rows.map((row) => SAMPLE_COLUMNS.map((col) => (row[col] == null ? '' : row[col])).join(',')).join('\n')}\n`;
  const parsedCsv = parseArrayBuffer(new TextEncoder().encode(csv), '示例.csv');
  assert.equal(parsedCsv.error, undefined);
  assert.equal(numericStats(parsedCsv.rows, '高等数学').median, 73.5);
  assert.equal(numericStats(parsedCsv.rows, '大学物理').missing, 1);

  const sheet = XLSX.utils.aoa_to_sheet([
    SAMPLE_COLUMNS,
    ...rows.map((row) => SAMPLE_COLUMNS.map((col) => row[col])),
  ]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['封面']]), '封面');
  XLSX.utils.book_append_sheet(book, sheet, '课程记录');
  const xlsx = parseArrayBuffer(XLSX.write(book, { type: 'array', bookType: 'xlsx' }), '示例.xlsx');
  assert.equal(xlsx.sheetName, '课程记录');
  assert.match(xlsx.notes.join(''), /2个工作表/);
  assert.equal(numericStats(xlsx.rows, '实验得分').missing, 1);

  const quoted = parseArrayBuffer(new TextEncoder().encode('班级,金额\n"理科1班","1,200"\n'), '金额.csv');
  assert.equal(quoted.rows[0].金额, 1200);

  const titled = parseArrayBuffer(new TextEncoder().encode('理学院成绩\n班级,分数\n理科1班,90\n'), '标题.csv');
  assert.equal(titled.rows.length, 1);
  assert.equal(titled.rows[0].分数, 90);
  assert.match(titled.notes[0], /第1行/);

  assert.match(parseArrayBuffer(new TextEncoder().encode('姓名,班级\n'), '空.csv').error, /空的/);
  assert.match(parseArrayBuffer(new TextEncoder().encode('姓名,班级\n张三,理科1班\n'), '文本.csv').error, /没有找到数值列/);
  assert.match(parseArrayBuffer(new Uint8Array([1, 2, 3]), '笔记.txt').error, /不支持/);
  assert.match(parseArrayBuffer(new Uint8Array([1, 2, 3, 4]), '坏了.xlsx').error, /无法读取/);

  execFileSync('python3', ['-c', 'open("/tmp/cup-gbk.csv","wb").write("班级,分数\\n理科1班,88\\n".encode("gb18030"))']);
  const gbk = parseArrayBuffer(readFileSync('/tmp/cup-gbk.csv'), '成绩.csv');
  assert.equal(gbk.rows[0].班级, '理科1班');
  assert.equal(gbk.rows[0].分数, 88);
});
