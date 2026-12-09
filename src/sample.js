export const SAMPLE_COLUMNS = ['周次', '班级', '小组', '高等数学', '大学物理', '实验得分'];

const CLASSES = [
  {
    班级: '理科1班',
    小组: '甲组',
    高等数学: [78, 80, 82, 85, 86, 88],
    大学物理: [75, 77, 79, 81, 84, 86],
    实验得分: [90, 88, 92, 91, 93, 94],
  },
  {
    班级: '理科2班',
    小组: '乙组',
    高等数学: [70, 72, 74, 73, 76, 75],
    大学物理: [80, 82, 81, 85, 84, 88],
    实验得分: [85, 84, 86, 80, 87, null],
  },
  {
    班级: '理科3班',
    小组: '甲组',
    高等数学: [65, 68, 66, 70, 71, 69],
    大学物理: [60, 63, 62, null, 66, 65],
    实验得分: [70, 72, 71, 74, 73, 75],
  },
];

export function getSampleRows() {
  const rows = [];
  for (let week = 1; week <= 6; week += 1) {
    for (const item of CLASSES) {
      rows.push({
        周次: week,
        班级: item.班级,
        小组: item.小组,
        高等数学: item.高等数学[week - 1],
        大学物理: item.大学物理[week - 1],
        实验得分: item.实验得分[week - 1],
      });
    }
  }
  return rows;
}

export const SAMPLE_META = {
  name: '示例数据',
  isSample: true,
  description: '理学院3个班、6个周次的课程记录。这是内置示例，不是真实学生记录。',
};
