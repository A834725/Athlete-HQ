import { daysBetween, formatDate } from './model.js';

function positions(values, width) {
  const edge = 13;
  const graphWidth = Math.max(0, width - edge - 48);
  const duration = daysBetween(values[0].date, values.at(-1).date);
  return values.map(item => edge + graphWidth * (duration ? daysBetween(values[0].date, item.date) / duration : .5));
}

export function chartPoint(canvas, clientX) {
  const { values, active } = JSON.parse(canvas.dataset.chart);
  const rect = canvas.getBoundingClientRect();
  const x = clientX - rect.left;
  const points = positions(values, rect.width);
  let nearest = Math.max(0, values.findIndex(item => item.id === active));
  for (let index = 0; index < points.length; index += 1) {
    if (Math.abs(points[index] - x) < Math.abs(points[nearest] - x)) nearest = index;
  }
  return values[nearest].id;
}

export function drawMetricChart(canvas) {
  const { values, unit, active } = JSON.parse(canvas.dataset.chart);
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height || !values.length) return;
  const dpr = devicePixelRatio || 1;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const styles = getComputedStyle(canvas);
  const color = key => styles.getPropertyValue(key).trim();
  ctx.scale(dpr, dpr);
  ctx.font = '10px Manrope, sans-serif';

  const top = 14;
  const bottom = height - 23;
  const numbers = values.map(item => item.value);
  const min = Math.min(...numbers);
  const max = Math.max(...numbers);
  const padding = Math.max(.5, (max - min) * .14);
  const lower = min - padding;
  const span = max - min + 2 * padding;
  for (let index = 0; index < 4; index += 1) {
    const fraction = index / 3;
    const y = top + (bottom - top) * fraction;
    ctx.beginPath();
    ctx.strokeStyle = color('--line-strong');
    ctx.setLineDash([3, 5]);
    ctx.moveTo(5, y);
    ctx.lineTo(width - 43, y);
    ctx.stroke();
    ctx.fillStyle = color('--muted');
    ctx.textAlign = 'right';
    ctx.fillText(`${(lower + span * (1 - fraction)).toFixed(1)} ${unit}`, width - 2, y + 3);
  }
  ctx.setLineDash([]);
  const xs = positions(values, width);
  const points = values.map((item, index) => ({
    x: xs[index], y: bottom - (bottom - top) * (item.value - lower) / span,
  }));
  function trace() {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  }
  if (points.length > 1) {
    trace();
    ctx.lineTo(points.at(-1).x, bottom);
    ctx.lineTo(points[0].x, bottom);
    ctx.closePath();
    const gradient = ctx.createLinearGradient(0, top, 0, bottom);
    gradient.addColorStop(0, color('--accent-bg'));
    gradient.addColorStop(1, color('--panel'));
    ctx.fillStyle = gradient;
    ctx.fill();
    trace();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = color('--accent-text');
    ctx.stroke();
  }
  points.forEach((point, index) => {
    ctx.beginPath();
    ctx.arc(point.x, point.y, values[index].id === active ? 5 : 2.5, 0, Math.PI * 2);
    ctx.fillStyle = color('--accent-text');
    ctx.fill();
  });
  ctx.fillStyle = color('--muted');
  ctx.textAlign = 'left';
  ctx.fillText(formatDate(values[0].date), 5, height - 4);
  if (values[0].date !== values.at(-1).date) {
    ctx.textAlign = 'right';
    ctx.fillText(formatDate(values.at(-1).date), width - 43, height - 4);
  }
}
