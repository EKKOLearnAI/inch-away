import * as T from 'three';

// Make a new branching discharge only at the moment of a strike. The sky
// projects it in a fixed world direction, including through reflected rays.
export function drawStrike(uniform) {
  const size = 768;
  if (!uniform.value) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    uniform.value = new T.CanvasTexture(canvas);
  }
  const c = uniform.value.image.getContext('2d');
  c.fillStyle = '#000';
  c.fillRect(0, 0, size, size);
  c.strokeStyle = '#fff';
  c.lineJoin = 'round';
  c.lineCap = 'round';
  function bolt(x, y, x2, y2, width, depth) {
    const path = [[x, y]];
    function split(a, b, u, v, span) {
      if (span < 4) {
        path.push([u, v]);
        return;
      }
      const midX = (a + u) * 0.5 + (Math.random() - 0.5) * span * 0.36;
      const midY = (b + v) * 0.5 + (Math.random() - 0.5) * span * 0.16;
      split(a, b, midX, midY, span / 2);
      split(midX, midY, u, v, span / 2);
    }
    split(x, y, x2, y2, Math.hypot(x2 - x, y2 - y));
    if (depth) {
      const forks = depth === 2 ? 7 : 2;
      for (let k = 0; k < forks; k++) {
        const [a, b] = path[Math.floor(path.length * (0.18 + (0.53 * (k + Math.random())) / forks))];
        const dir = k % 2 ? 1 : -1;
        const reach = (y2 - y) * (0.12 + 0.16 * Math.random());
        bolt(a, b, a + dir * reach * (0.34 + Math.random() * 0.72), b + reach, width * 0.46, depth - 1);
      }
    }
    c.beginPath();
    for (const [u, v] of path) c.lineTo(u, v);
    for (const [scale, opacity] of [
      [16, 0.036],
      [6, 0.1],
      [2.6, 0.22],
      [1, 0.97],
    ]) {
      c.globalAlpha = opacity * (depth === 2 ? 1 : depth ? 0.54 : 0.22);
      c.lineWidth = width * scale;
      c.stroke();
    }
    c.globalAlpha = 1;
  }
  bolt(344 + 80 * Math.random(), -2, 335 + 98 * Math.random(), size + 2, 2.3, 2);
  uniform.value.needsUpdate = true;
}
