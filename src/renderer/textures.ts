import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvasTexture(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, size: number) => void,
  repeat = 1
): THREE.CanvasTexture {
  const existing = textureCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function getGrassTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'grass',
    256,
    (ctx, s) => {
      ctx.fillStyle = '#6ec65e';
      ctx.fillRect(0, 0, s, s);
      // Soft painterly grass variation (subtle radial gradients instead of hard circles)
      const patches = [
        { x: 48, y: 58, r: 68, c: 'rgba(130, 220, 108, 0.26)' },
        { x: 175, y: 85, r: 78, c: 'rgba(84, 174, 72, 0.22)' },
        { x: 115, y: 195, r: 72, c: 'rgba(136, 226, 112, 0.24)' },
        { x: 218, y: 215, r: 60, c: 'rgba(86, 176, 74, 0.2)' },
      ];
      for (const p of patches) {
        const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
        g.addColorStop(0, p.c);
        g.addColorStop(1, 'rgba(110, 198, 94, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Subtle grass blades & tiny sunny blossoms
      for (let i = 0; i < 65; i++) {
        const x = (i * 73 + 19) % s;
        const y = (i * 137 + 31) % s;
        ctx.fillStyle = i % 3 === 0 ? '#8ae074' : '#52a646';
        ctx.fillRect(x, y, 4, 10);
        if (i % 14 === 0) {
          ctx.fillStyle = i % 28 === 0 ? '#fff59d' : '#ffffff';
          ctx.beginPath();
          ctx.arc(x + 2, y, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    },
    1
  );
}

export function getStoneTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'stone',
    256,
    (ctx, s) => {
      ctx.fillStyle = '#c5ccd4';
      ctx.fillRect(0, 0, s, s);
      const tile = 64;
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
          const ox = (row % 2) * (tile / 2);
          const x = (col * tile + ox) % s;
          const y = row * tile;
          const shade = ((row * 5 + col * 3) % 3) * 8;
          ctx.fillStyle = `rgb(${205 - shade}, ${210 - shade}, ${218 - shade})`;
          ctx.fillRect(x + 3, y + 3, tile - 6, tile - 6);
          ctx.strokeStyle = '#9aa3b0';
          ctx.lineWidth = 3;
          ctx.strokeRect(x + 3, y + 3, tile - 6, tile - 6);
        }
      }
    },
    1
  );
}

export function getWoodTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'wood',
    256,
    (ctx, s) => {
      ctx.fillStyle = '#c98a52';
      ctx.fillRect(0, 0, s, s);
      const planks = 6;
      const ph = s / planks;
      for (let i = 0; i < planks; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#cf9259' : '#be7f48';
        ctx.fillRect(0, i * ph + 2, s, ph - 4);
        ctx.fillStyle = '#9b6233';
        ctx.fillRect(0, i * ph, s, 3);
        // Subtle grain lines
        ctx.strokeStyle = 'rgba(120, 68, 28, 0.25)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, i * ph + ph * 0.5);
        ctx.bezierCurveTo(s * 0.3, i * ph + ph * 0.3, s * 0.7, i * ph + ph * 0.7, s, i * ph + ph * 0.5);
        ctx.stroke();
      }
    },
    1
  );
}

export function getWaterTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'water',
    256,
    (ctx, s) => {
      ctx.fillStyle = '#38b6e8';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.lineWidth = 6;
      for (let y = 24; y < s; y += 44) {
        ctx.beginPath();
        for (let x = 0; x <= s; x += 16) {
          const wy = y + Math.sin((x / s) * Math.PI * 4) * 7;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.stroke();
      }
    },
    1
  );
}

export function getMagicBridgeTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'bridge',
    256,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, s, s);
      grad.addColorStop(0, '#ffe27a');
      grad.addColorStop(0.5, '#ffb74d');
      grad.addColorStop(1, '#ffe27a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 6;
      for (let i = 16; i < s; i += 48) {
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(s, i);
        ctx.stroke();
      }
    },
    1
  );
}

export function getCrateTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'crate',
    256,
    (ctx, s) => {
      ctx.fillStyle = '#9ea8b8';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#6f7887';
      ctx.lineWidth = 18;
      ctx.strokeRect(10, 10, s - 20, s - 20);
      // Engraved paw emblem in center to telegraph Bruno's push power!
      ctx.fillStyle = '#d4a373';
      ctx.beginPath();
      ctx.ellipse(s / 2, s / 2 + 18, 36, 28, 0, 0, Math.PI * 2);
      ctx.fill();
      const toes = [
        [-36, -24],
        [-13, -40],
        [13, -40],
        [36, -24],
      ];
      for (const [tx, ty] of toes) {
        ctx.beginPath();
        ctx.ellipse(s / 2 + tx, s / 2 + ty, 13, 17, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1
  );
}
