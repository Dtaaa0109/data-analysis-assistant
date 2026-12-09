export const PALETTES = [
  {
    id: 'academic',
    label: '学术蓝',
    colors: ['#0e4d6c', '#c4552a', '#1f7a4d', '#b8860b', '#3d4f8a', '#6b4c7a'],
  },
  {
    id: 'okabe',
    label: '色盲友好',
    colors: ['#0072B2', '#E69F00', '#009E73', '#D55E00', '#CC79A7', '#56B4E9', '#000000'],
  },
  {
    id: 'ink',
    label: '墨色',
    colors: ['#1c2430', '#4c6a82', '#8a5a44', '#2f6f4e', '#6b4c7a', '#8d6b2f'],
  },
];

export function paletteById(id) {
  return PALETTES.find((item) => item.id === id) || PALETTES[0];
}
