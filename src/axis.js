export function axisLabel(title, unit) {
  const name = String(title || '').trim();
  const mark = String(unit || '').trim();
  if (name && mark) return `${name}/${mark}`;
  return name || mark;
}

export function figureCaption(text) {
  const body = String(text || '').trim();
  if (!body) return '';
  if (/^图\d+/.test(body)) return body;
  return `图1 ${body}`;
}
