export function numericValues(rows, col) {
  const values = [];
  for (const row of rows) {
    const value = row[col];
    if (typeof value === 'number' && Number.isFinite(value)) values.push(value);
  }
  return values;
}

export function medianOfSorted(sorted) {
  const size = sorted.length;
  if (!size) return null;
  const mid = Math.floor(size / 2);
  return size % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function sampleStd(values, knownMean) {
  if (values.length < 2) return null;
  const mean = knownMean ?? values.reduce((sum, value) => sum + value, 0) / values.length;
  const square = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return Math.sqrt(square / (values.length - 1));
}

export function numericStats(rows, col) {
  const values = numericValues(rows, col);
  let missing = 0;
  for (const row of rows) {
    const value = row[col];
    if (typeof value !== 'number' || !Number.isFinite(value)) missing += 1;
  }
  if (!values.length) {
    return { count: 0, missing, mean: null, median: null, min: null, max: null, std: null, range: null };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    count: values.length,
    missing,
    mean,
    median: medianOfSorted(sorted),
    min: sorted[0],
    max: sorted[sorted.length - 1],
    std: sampleStd(values, mean),
    range: sorted[sorted.length - 1] - sorted[0],
  };
}

// Tukey hinges: median is excluded from both halves when the count is odd.
export function fiveNumber(values) {
  const sorted = values.filter((value) => typeof value === 'number' && Number.isFinite(value)).sort((a, b) => a - b);
  const size = sorted.length;
  if (!size) return null;
  const median = medianOfSorted(sorted);
  const lower = size % 2 ? sorted.slice(0, Math.floor(size / 2)) : sorted.slice(0, size / 2);
  const upper = size % 2 ? sorted.slice(Math.floor(size / 2) + 1) : sorted.slice(size / 2);
  const q1 = lower.length ? medianOfSorted(lower) : median;
  const q3 = upper.length ? medianOfSorted(upper) : median;
  const iqr = q3 - q1;
  const lowFence = q1 - 1.5 * iqr;
  const highFence = q3 + 1.5 * iqr;
  const inliers = sorted.filter((value) => value >= lowFence && value <= highFence);
  const outliers = sorted.filter((value) => value < lowFence || value > highFence);
  return {
    min: inliers.length ? inliers[0] : sorted[0],
    q1,
    median,
    q3,
    max: inliers.length ? inliers[inliers.length - 1] : sorted[size - 1],
    outliers,
    n: size,
  };
}

export function groupMeans(rows, groupCol, valueCol) {
  const groups = new Map();
  for (const row of rows) {
    const name = row[groupCol];
    const value = row[valueCol];
    if (name === null || name === undefined || name === '') continue;
    if (typeof value !== 'number' || !Number.isFinite(value)) continue;
    const key = String(name);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(value);
  }
  return [...groups.entries()].map(([name, list]) => ({
    name,
    n: list.length,
    mean: list.reduce((sum, value) => sum + value, 0) / list.length,
  }));
}

export function pearson(rows, left, right) {
  const xs = [];
  const ys = [];
  for (const row of rows) {
    const x = row[left];
    const y = row[right];
    if (typeof x === 'number' && Number.isFinite(x) && typeof y === 'number' && Number.isFinite(y)) {
      xs.push(x);
      ys.push(y);
    }
  }
  const n = xs.length;
  if (n < 3) return null;
  const meanX = xs.reduce((sum, value) => sum + value, 0) / n;
  const meanY = ys.reduce((sum, value) => sum + value, 0) / n;
  let product = 0;
  let squareX = 0;
  let squareY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    product += dx * dy;
    squareX += dx * dx;
    squareY += dy * dy;
  }
  if (squareX === 0 || squareY === 0) return { r: 0, n, constant: true };
  return { r: product / Math.sqrt(squareX * squareY), n, constant: false };
}
