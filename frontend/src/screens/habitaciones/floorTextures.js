import * as THREE from 'three';

function makeCanvasTexture(drawFn, { width = 256, height = 256, repeatX = 1, repeatY = 1 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) drawFn(ctx, width, height);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

// Session-level cached procedural textures (100% offline, StrictMode-safe, ~1.5 MB total GPU memory).
let textureCache = null;

export function getFloorTextures() {
  if (textureCache) return textureCache;

  const woodFloor = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#f2ede4';
    ctx.fillRect(0, 0, w, h);
    const planks = 8;
    const ph = h / planks;
    for (let i = 0; i < planks; i += 1) {
      const y = i * ph;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 114, 86, 0.055)' : 'rgba(104, 84, 62, 0.025)';
      ctx.fillRect(0, y, w, ph);
      ctx.strokeStyle = 'rgba(116, 94, 70, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();

      // Subtle staggered vertical plank joint
      const jointX = ((i * 89 + 40) % (w - 40)) + 20;
      ctx.beginPath();
      ctx.moveTo(jointX, y);
      ctx.lineTo(jointX, y + ph);
      ctx.stroke();
    }
  }, { repeatX: 2.5, repeatY: 2.5 });

  const corridorTile = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#e6ecef';
    ctx.fillRect(0, 0, w, h);
    const cells = 4;
    const step = w / cells;
    for (let gx = 0; gx < cells; gx += 1) {
      for (let gy = 0; gy < cells; gy += 1) {
        ctx.fillStyle = (gx + gy) % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(155,176,184,0.09)';
        ctx.fillRect(gx * step + 1, gy * step + 1, step - 2, step - 2);
      }
    }
    ctx.strokeStyle = 'rgba(132, 152, 160, 0.34)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i <= cells; i += 1) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  }, { repeatX: 10, repeatY: 1.4 });

  const bathTile = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#edf1f2';
    ctx.fillRect(0, 0, w, h);
    const cells = 6;
    const step = w / cells;
    ctx.strokeStyle = 'rgba(148, 163, 170, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= cells; i += 1) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  }, { repeatX: 1.5, repeatY: 1.5 });

  const patioStone = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#e2dccf';
    ctx.fillRect(0, 0, w, h);
    const cols = 4;
    const rows = 4;
    const cw = w / cols;
    const ch = h / rows;
    for (let r = 0; r < rows; r += 1) {
      const offset = r % 2 === 0 ? 0 : cw * 0.5;
      for (let c = -1; c <= cols; c += 1) {
        const x = c * cw + offset;
        const y = r * ch;
        const shade = ((r * 7 + c * 13) % 3) * 0.03;
        ctx.fillStyle = `rgba(110, 98, 78, ${0.04 + shade})`;
        ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);
        ctx.strokeStyle = 'rgba(128, 118, 102, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(x + 1, y + 1, cw - 2, ch - 2);
      }
    }
  }, { repeatX: 14, repeatY: 1.3 });

  const commonTile = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#f3ece0';
    ctx.fillRect(0, 0, w, h);
    const cells = 4;
    const step = w / cells;
    ctx.strokeStyle = 'rgba(165, 148, 126, 0.22)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i <= cells; i += 1) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, h);
      ctx.moveTo(0, p);
      ctx.lineTo(w, p);
      ctx.stroke();
    }
  }, { repeatX: 4, repeatY: 4 });

  const utilityFloor = makeCanvasTexture((ctx, w, h) => {
    ctx.fillStyle = '#e1e7ea';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(84, 104, 112, 0.16)';
    ctx.lineWidth = 2;
    for (let i = -w; i < w * 2; i += 24) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.stroke();
    }
  }, { repeatX: 1.5, repeatY: 1.5 });

  textureCache = {
    woodFloor,
    corridorTile,
    bathTile,
    patioStone,
    commonTile,
    utilityFloor,
  };
  return textureCache;
}

const labelTextureCache = new Map();

export function getFloorLabelTexture(text, { color = '#3c4a4f', bg = 'rgba(255, 253, 248, 0.86)' } = {}) {
  const key = `${text}|${color}|${bg}`;
  if (labelTextureCache.has(key)) return labelTextureCache.get(key);

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.roundRect(16, 20, 480, 88, 22);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 112, 98, 0.35)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.font = '700 42px "Inter Variable", "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.toUpperCase(), 256, 65, 444);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  labelTextureCache.set(key, texture);
  return texture;
}
