import * as THREE from 'three';

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size = 512, logicalSize = size): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  if (logicalSize !== size) {
    ctx.scale(size / logicalSize, size / logicalSize);
  }
  return { canvas, ctx };
}

function configureTexture(
  canvas: HTMLCanvasElement,
  options: {
    colorSpace?: THREE.ColorSpace;
    repeatX?: number;
    repeatY?: number;
    anisotropy: number;
    wrap?: THREE.Wrapping;
    isSprite?: boolean;
  },
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = options.colorSpace ?? THREE.NoColorSpace;
  tex.wrapS = options.wrap ?? THREE.RepeatWrapping;
  tex.wrapT = options.wrap ?? THREE.RepeatWrapping;
  tex.repeat.set(options.repeatX ?? 1, options.repeatY ?? 1);
  if (options.isSprite) {
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = 1;
  } else {
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.anisotropy = options.anisotropy;
  }
  tex.needsUpdate = true;
  return tex;
}

export interface TextureBundle {
  wallpaperMap: THREE.CanvasTexture;
  wallpaperBump: THREE.CanvasTexture;
  wallpaperRough: THREE.CanvasTexture;
  floorMap: THREE.CanvasTexture;
  floorBump: THREE.CanvasTexture;
  floorRough: THREE.CanvasTexture;
  ceilingMap: THREE.CanvasTexture;
  ceilingBump: THREE.CanvasTexture;
  woodMap: THREE.CanvasTexture;
  woodBump: THREE.CanvasTexture;
  pantryTileMap: THREE.CanvasTexture;
  pantryTileBump: THREE.CanvasTexture;
  fabricMap: THREE.CanvasTexture;
  fabricBump: THREE.CanvasTexture;
  rugMap: THREE.CanvasTexture;
  doorMap: THREE.CanvasTexture;
  doorBump: THREE.CanvasTexture;
  paintingMap: THREE.CanvasTexture;
  knurlBump: THREE.CanvasTexture;
  flameSprite: THREE.CanvasTexture;
  dustSprite: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(maxAnisotropy: number): TextureBundle {
  const anisotropy = Math.max(1, Math.min(8, maxAnisotropy));
  const disposables: THREE.Texture[] = [];
  const track = <T extends THREE.Texture>(t: T): T => {
    disposables.push(t);
    return t;
  };

  // === 1. AGED STAINED WALLPAPER ===
  const wpColor = makeCanvas(512);
  const wpBump = makeCanvas(256, 512);
  const wpRough = makeCanvas(256, 512);
  {
    const rng = mulberry32(101);
    const c = wpColor.ctx;
    const b = wpBump.ctx;
    const r = wpRough.ctx;

    c.fillStyle = '#7c745f';
    c.fillRect(0, 0, 512, 512);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, 512, 512);
    r.fillStyle = '#d8d8d8';
    r.fillRect(0, 0, 512, 512);

    // Subtle vintage vertical stripes & faded damask diamond motif
    for (let x = 0; x < 512; x += 64) {
      c.fillStyle = 'rgba(28, 25, 19, 0.36)';
      c.fillRect(x, 0, 22, 512);
      c.fillStyle = 'rgba(92, 84, 65, 0.14)';
      c.fillRect(x + 22, 0, 4, 512);
      c.fillRect(x + 58, 0, 3, 512);

      // Faint vintage diamond pattern inside stripe
      c.fillStyle = 'rgba(72, 66, 48, 0.22)';
      for (let y = 16; y < 512; y += 64) {
        c.beginPath();
        c.moveTo(x + 42, y - 14);
        c.lineTo(x + 52, y);
        c.lineTo(x + 42, y + 14);
        c.lineTo(x + 32, y);
        c.closePath();
        c.fill();

        b.fillStyle = 'rgba(165, 165, 165, 0.35)';
        b.beginPath();
        b.moveTo(x + 42, y - 14);
        b.lineTo(x + 52, y);
        b.lineTo(x + 42, y + 14);
        b.lineTo(x + 32, y);
        b.closePath();
        b.fill();
      }
    }

    // Damp vertical water streaks
    for (let i = 0; i < 42; i++) {
      const sx = rng() * 512;
      const sy = rng() * 340;
      const sw = 8 + rng() * 38;
      const sh = 90 + rng() * 260;
      const grad = c.createLinearGradient(sx, sy, sx, sy + sh);
      const dark = rng() > 0.4 ? '18, 16, 12' : '44, 48, 34';
      grad.addColorStop(0, `rgba(${dark}, 0)`);
      grad.addColorStop(0.25, `rgba(${dark}, ${0.15 + rng() * 0.22})`);
      grad.addColorStop(1, `rgba(${dark}, 0)`);
      c.fillStyle = grad;
      c.fillRect(sx - sw / 2, sy, sw, sh);

      r.fillStyle = `rgba(202, 202, 202, ${0.15 + rng() * 0.15})`;
      r.fillRect(sx - sw / 2, sy, sw * 0.7, sh * 0.8);
    }

    // Bottom grime & mold blotches
    const bottomGrad = c.createLinearGradient(0, 320, 0, 512);
    bottomGrad.addColorStop(0, 'rgba(14, 13, 10, 0)');
    bottomGrad.addColorStop(1, 'rgba(12, 11, 8, 0.62)');
    c.fillStyle = bottomGrad;
    c.fillRect(0, 320, 512, 192);

    // Fine peeling paper edges & plaster chips
    for (let i = 0; i < 24; i++) {
      const px = rng() * 512;
      const py = rng() * 512;
      const pw = 10 + rng() * 34;
      const ph = 18 + rng() * 62;
      c.fillStyle = `rgba(68, 63, 55, ${0.28 + rng() * 0.28})`;
      c.beginPath();
      c.moveTo(px, py);
      c.lineTo(px + pw, py + rng() * 14);
      c.lineTo(px + pw * 0.85, py + ph);
      c.lineTo(px + rng() * 8, py + ph * 0.9);
      c.closePath();
      c.fill();

      b.fillStyle = 'rgba(70, 70, 70, 0.55)';
      b.fillRect(px, py, pw * 0.8, ph * 0.8);
    }

    // Micro grain noise
    for (let i = 0; i < 6500; i++) {
      const nx = rng() * 512;
      const ny = rng() * 512;
      const v = Math.floor(rng() * 35);
      c.fillStyle = `rgba(${v}, ${v - 2}, ${v - 5}, 0.22)`;
      c.fillRect(nx, ny, 2, 2);
      const bv = Math.floor(110 + rng() * 35);
      b.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.25)`;
      b.fillRect(nx, ny, 2, 2);
    }
  }

  // === 2. DARK WOODEN FLOORBOARDS ===
  const flColor = makeCanvas(512);
  const flBump = makeCanvas(256, 512);
  const flRough = makeCanvas(256, 512);
  {
    const rng = mulberry32(202);
    const c = flColor.ctx;
    const b = flBump.ctx;
    const r = flRough.ctx;

    c.fillStyle = '#5c432e';
    c.fillRect(0, 0, 512, 512);
    b.fillStyle = '#909090';
    b.fillRect(0, 0, 512, 512);
    r.fillStyle = '#b4b4b4';
    r.fillRect(0, 0, 512, 512);

    const planks = 8;
    const plankW = 512 / planks;
    for (let p = 0; p < planks; p++) {
      const x = p * plankW;
      const baseR = 92 + Math.floor(rng() * 32);
      const baseG = 68 + Math.floor(rng() * 22);
      const baseB = 46 + Math.floor(rng() * 16);
      c.fillStyle = `rgb(${baseR}, ${baseG}, ${baseB})`;
      c.fillRect(x, 0, plankW, 512);

      const roughVal = Math.floor(204 + rng() * 34);
      r.fillStyle = `rgb(${roughVal}, ${roughVal}, ${roughVal})`;
      r.fillRect(x, 0, plankW, 512);

      // Wood grain fibers
      for (let g = 0; g < 60; g++) {
        const gx = x + rng() * plankW;
        const alpha = 0.08 + rng() * 0.2;
        const shade = rng() > 0.5 ? `rgba(18, 12, 8, ${alpha})` : `rgba(82, 59, 39, ${alpha})`;
        c.fillStyle = shade;
        c.fillRect(gx, 0, 1 + rng() * 2, 512);

        const bVal = rng() > 0.5 ? 115 : 160;
        b.fillStyle = `rgba(${bVal}, ${bVal}, ${bVal}, 0.25)`;
        b.fillRect(gx, 0, 1.5, 512);
      }

      // Plank seams
      c.fillStyle = '#0c0805';
      c.fillRect(x, 0, 3, 512);
      b.fillStyle = '#141414';
      b.fillRect(x, 0, 4, 512);
      r.fillStyle = '#f2f2f2';
      r.fillRect(x, 0, 4, 512);

      // Horizontal board joint
      const jointY = Math.floor(((p * 173 + 90) % 440) + 36);
      c.fillStyle = '#0e0906';
      c.fillRect(x, jointY, plankW, 2);
      b.fillStyle = '#1a1a1a';
      b.fillRect(x, jointY, plankW, 3);

      // Occasional knot
      if (rng() > 0.45) {
        const kx = x + 16 + rng() * (plankW - 32);
        const ky = rng() * 512;
        const grad = c.createRadialGradient(kx, ky, 1, kx, ky, 11);
        grad.addColorStop(0, 'rgba(15, 10, 6, 0.75)');
        grad.addColorStop(1, 'rgba(30, 20, 12, 0)');
        c.fillStyle = grad;
        c.beginPath();
        c.ellipse(kx, ky, 7, 14, 0, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Soft aged scuff streaks
    for (let i = 0; i < 16; i++) {
      const dx = rng() * 512;
      const dy = rng() * 512;
      const rad = 18 + rng() * 44;
      const grad = c.createRadialGradient(dx, dy, 2, dx, dy, rad);
      grad.addColorStop(0, 'rgba(32, 24, 18, 0.14)');
      grad.addColorStop(1, 'rgba(32, 24, 18, 0)');
      c.fillStyle = grad;
      c.fillRect(dx - rad, dy - rad, rad * 2, rad * 2);

      r.fillStyle = 'rgba(205, 205, 205, 0.14)';
      r.beginPath();
      r.ellipse(dx, dy, rad * 0.45, rad * 1.1, 0, 0, Math.PI * 2);
      r.fill();
    }
  }

  // === 3. CRACKED PLASTER CEILING ===
  const clColor = makeCanvas(512);
  const clBump = makeCanvas(256, 512);
  {
    const rng = mulberry32(303);
    const c = clColor.ctx;
    const b = clBump.ctx;
    c.fillStyle = '#757166';
    c.fillRect(0, 0, 512, 512);
    b.fillStyle = '#888888';
    b.fillRect(0, 0, 512, 512);

    // Water rings & damp blotches
    for (let i = 0; i < 20; i++) {
      const x = rng() * 512;
      const y = rng() * 512;
      const rad = 30 + rng() * 90;
      const g = c.createRadialGradient(x, y, rad * 0.2, x, y, rad);
      g.addColorStop(0, 'rgba(30, 27, 22, 0.3)');
      g.addColorStop(0.8, 'rgba(22, 19, 15, 0.25)');
      g.addColorStop(1, 'rgba(22, 19, 15, 0)');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }

    // Branching hairline cracks
    for (let i = 0; i < 16; i++) {
      let cx = rng() * 512;
      let cy = rng() * 512;
      let angle = rng() * Math.PI * 2;
      c.strokeStyle = 'rgba(14, 13, 11, 0.75)';
      c.lineWidth = 1.2 + rng() * 1.4;
      b.strokeStyle = '#181818';
      b.lineWidth = 2.2;
      c.beginPath();
      b.beginPath();
      c.moveTo(cx, cy);
      b.moveTo(cx, cy);
      const steps = 10 + Math.floor(rng() * 12);
      for (let s = 0; s < steps; s++) {
        angle += (rng() - 0.5) * 1.1;
        cx += Math.cos(angle) * (10 + rng() * 14);
        cy += Math.sin(angle) * (10 + rng() * 14);
        c.lineTo(cx, cy);
        b.lineTo(cx, cy);
      }
      c.stroke();
      b.stroke();
    }

    // Plaster noise
    for (let i = 0; i < 4000; i++) {
      const nx = rng() * 512;
      const ny = rng() * 512;
      const v = Math.floor(42 + rng() * 34);
      c.fillStyle = `rgba(${v}, ${v - 1}, ${v - 3}, 0.22)`;
      c.fillRect(nx, ny, 2.5, 2.5);
      const bv = Math.floor(110 + rng() * 48);
      b.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.25)`;
      b.fillRect(nx, ny, 2, 2);
    }
  }

  // === 4. DUSTY AGED FURNITURE WOOD ===
  const wdColor = makeCanvas(512);
  const wdBump = makeCanvas(256, 512);
  {
    const rng = mulberry32(404);
    const c = wdColor.ctx;
    const b = wdBump.ctx;
    c.fillStyle = '#62452e';
    c.fillRect(0, 0, 512, 512);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, 512, 512);

    for (let y = 0; y < 512; y += 2) {
      const wave = Math.sin(y * 0.045) * 12 + Math.sin(y * 0.13) * 4;
      const v = 78 + Math.floor(rng() * 28 + wave * 0.5);
      c.fillStyle = `rgba(${v + 24}, ${v + 6}, ${Math.max(12, v - 14)}, 0.45)`;
      c.fillRect(0, y, 512, 2);
      const bv = Math.floor(110 + rng() * 40);
      b.fillStyle = `rgba(${bv}, ${bv}, ${bv}, 0.35)`;
      b.fillRect(0, y, 512, 2);
    }

    // Dust & worn edge mottling
    for (let i = 0; i < 16; i++) {
      const x = rng() * 512;
      const y = rng() * 512;
      const rad = 28 + rng() * 70;
      const g = c.createRadialGradient(x, y, 2, x, y, rad);
      g.addColorStop(0, 'rgba(92, 85, 74, 0.16)');
      g.addColorStop(1, 'rgba(92, 85, 74, 0)');
      c.fillStyle = g;
      c.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }

  // === 5. GRIMY PANTRY FLOOR TILE ===
  const ptColor = makeCanvas(512);
  const ptBump = makeCanvas(256, 512);
  {
    const rng = mulberry32(505);
    const c = ptColor.ctx;
    const b = ptBump.ctx;
    c.fillStyle = '#2b2b27';
    c.fillRect(0, 0, 512, 512);
    b.fillStyle = '#999999';
    b.fillRect(0, 0, 512, 512);

    const grid = 4;
    const cell = 512 / grid;
    for (let row = 0; row < grid; row++) {
      for (let col = 0; col < grid; col++) {
        const isDark = (row + col) % 2 === 0;
        const base = isDark ? 68 : 112;
        c.fillStyle = `rgb(${base + Math.floor(rng() * 8)}, ${base + Math.floor(rng() * 6)}, ${base - 4})`;
        c.fillRect(col * cell + 3, row * cell + 3, cell - 6, cell - 6);

        // Grout line
        b.fillStyle = '#1f1f1f';
        b.fillRect(col * cell, row * cell, cell, 4);
        b.fillRect(col * cell, row * cell, 4, cell);

        // Grime corners
        const g = c.createRadialGradient(
          col * cell + cell / 2,
          row * cell + cell / 2,
          cell * 0.25,
          col * cell + cell / 2,
          row * cell + cell / 2,
          cell * 0.72,
        );
        g.addColorStop(0, 'rgba(0,0,0,0)');
        g.addColorStop(1, 'rgba(14, 13, 10, 0.55)');
        c.fillStyle = g;
        c.fillRect(col * cell, row * cell, cell, cell);
      }
    }
  }

  // === 6. HEAVY WOVEN FABRIC (Curtains / Armchair / Bedding) ===
  const fbColor = makeCanvas(256);
  const fbBump = makeCanvas(256);
  {
    const rng = mulberry32(606);
    const c = fbColor.ctx;
    const b = fbBump.ctx;
    c.fillStyle = '#403835';
    c.fillRect(0, 0, 256, 256);
    b.fillStyle = '#808080';
    b.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 256; i += 4) {
      c.fillStyle = 'rgba(20, 18, 16, 0.25)';
      c.fillRect(i, 0, 2, 256);
      c.fillStyle = 'rgba(85, 75, 68, 0.2)';
      c.fillRect(0, i, 256, 2);

      b.fillStyle = 'rgba(175, 175, 175, 0.35)';
      b.fillRect(i, 0, 2, 256);
      b.fillStyle = 'rgba(65, 65, 65, 0.35)';
      b.fillRect(0, i, 256, 2);
    }

    for (let i = 0; i < 1200; i++) {
      c.fillStyle = `rgba(18, 15, 14, ${0.08 + rng() * 0.14})`;
      c.fillRect(rng() * 256, rng() * 256, 4, 4);
    }
  }

  // === 7. FADED VINTAGE RUG ===
  const rgColor = makeCanvas(512);
  {
    const rng = mulberry32(707);
    const c = rgColor.ctx;
    c.fillStyle = '#3b1f1c';
    c.fillRect(0, 0, 512, 512);

    // Outer frame borders
    c.strokeStyle = '#5c462e';
    c.lineWidth = 22;
    c.strokeRect(24, 24, 464, 464);

    c.strokeStyle = '#211817';
    c.lineWidth = 10;
    c.strokeRect(56, 56, 400, 400);

    c.strokeStyle = '#634332';
    c.lineWidth = 6;
    c.strokeRect(80, 80, 352, 352);

    // Center diamond medallion
    c.fillStyle = '#261a18';
    c.beginPath();
    c.moveTo(256, 128);
    c.lineTo(368, 256);
    c.lineTo(256, 384);
    c.lineTo(144, 256);
    c.closePath();
    c.fill();

    c.strokeStyle = '#6f5437';
    c.lineWidth = 8;
    c.stroke();

    // Aging wear & dust
    for (let i = 0; i < 2400; i++) {
      c.fillStyle = `rgba(40, 34, 28, ${0.12 + rng() * 0.25})`;
      c.fillRect(rng() * 512, rng() * 512, 3, 2);
    }
  }

  // === 8. AGED PANELED DOOR ===
  const drColor = makeCanvas(512);
  const drBump = makeCanvas(256, 512);
  {
    const c = drColor.ctx;
    const b = drBump.ctx;
    c.fillStyle = '#2c2017';
    c.fillRect(0, 0, 512, 512);
    b.fillStyle = '#888888';
    b.fillRect(0, 0, 512, 512);

    // Recessed door panels
    const panels = [
      [56, 44, 400, 190],
      [56, 276, 400, 190],
    ];
    for (const [px, py, pw, ph] of panels) {
      c.strokeStyle = '#18100a';
      c.lineWidth = 12;
      c.strokeRect(px, py, pw, ph);
      c.fillStyle = '#241911';
      c.fillRect(px + 8, py + 8, pw - 16, ph - 16);

      b.strokeStyle = '#222222';
      b.lineWidth = 14;
      b.strokeRect(px, py, pw, ph);
    }
  }

  // === 9. EERIE DARK OIL PAINTING ===
  const ptgCanvas = makeCanvas(256);
  {
    const c = ptgCanvas.ctx;
    const sky = c.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#161a1e');
    sky.addColorStop(0.55, '#2b2a24');
    sky.addColorStop(1, '#0d0b09');
    c.fillStyle = sky;
    c.fillRect(0, 0, 256, 256);

    // Distant murky hills
    c.fillStyle = '#141310';
    c.beginPath();
    c.moveTo(0, 165);
    c.quadraticCurveTo(75, 118, 155, 155);
    c.quadraticCurveTo(215, 130, 256, 160);
    c.lineTo(256, 256);
    c.lineTo(0, 256);
    c.closePath();
    c.fill();

    // Pale moon blotch behind cloud
    const moon = c.createRadialGradient(178, 68, 2, 178, 68, 34);
    moon.addColorStop(0, 'rgba(165, 158, 134, 0.55)');
    moon.addColorStop(1, 'rgba(165, 158, 134, 0)');
    c.fillStyle = moon;
    c.fillRect(130, 20, 96, 96);

    // Bare twisted tree silhouette
    c.strokeStyle = '#090807';
    c.lineWidth = 6;
    c.beginPath();
    c.moveTo(82, 240);
    c.quadraticCurveTo(76, 175, 92, 120);
    c.lineTo(118, 86);
    c.moveTo(88, 140);
    c.lineTo(54, 108);
    c.stroke();

    // Aged vignette
    const vig = c.createRadialGradient(128, 128, 45, 128, 128, 170);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.72)');
    c.fillStyle = vig;
    c.fillRect(0, 0, 256, 256);
  }

  // === 10. FLASHLIGHT KNURL BUMP ===
  const knurl = makeCanvas(256);
  {
    const c = knurl.ctx;
    c.fillStyle = '#404040';
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = '#e0e0e0';
    c.lineWidth = 4;
    for (let i = -256; i < 512; i += 16) {
      c.beginPath();
      c.moveTo(i, 0);
      c.lineTo(i + 256, 256);
      c.stroke();

      c.beginPath();
      c.moveTo(i + 256, 0);
      c.lineTo(i, 256);
      c.stroke();
    }
  }

  // === 11. FLAME GLOW SPRITE ===
  const flameC = makeCanvas(128);
  {
    const c = flameC.ctx;
    const g = c.createRadialGradient(64, 64, 2, 64, 64, 62);
    g.addColorStop(0, 'rgba(255, 240, 190, 0.95)');
    g.addColorStop(0.22, 'rgba(255, 170, 68, 0.65)');
    g.addColorStop(0.55, 'rgba(215, 88, 22, 0.22)');
    g.addColorStop(1, 'rgba(120, 30, 0, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  }

  // === 12. DUST MOTE SPRITE ===
  const dustC = makeCanvas(64);
  {
    const c = dustC.ctx;
    const g = c.createRadialGradient(32, 32, 0, 32, 32, 28);
    g.addColorStop(0, 'rgba(255, 245, 225, 0.85)');
    g.addColorStop(0.45, 'rgba(210, 200, 185, 0.25)');
    g.addColorStop(1, 'rgba(210, 200, 185, 0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 64, 64);
  }

  return {
    wallpaperMap: track(configureTexture(wpColor.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    wallpaperBump: track(configureTexture(wpBump.canvas, { anisotropy })),
    wallpaperRough: track(configureTexture(wpRough.canvas, { anisotropy })),
    floorMap: track(configureTexture(flColor.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    floorBump: track(configureTexture(flBump.canvas, { anisotropy })),
    floorRough: track(configureTexture(flRough.canvas, { anisotropy })),
    ceilingMap: track(configureTexture(clColor.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    ceilingBump: track(configureTexture(clBump.canvas, { anisotropy })),
    woodMap: track(configureTexture(wdColor.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    woodBump: track(configureTexture(wdBump.canvas, { anisotropy })),
    pantryTileMap: track(configureTexture(ptColor.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    pantryTileBump: track(configureTexture(ptBump.canvas, { anisotropy })),
    fabricMap: track(configureTexture(fbColor.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    fabricBump: track(configureTexture(fbBump.canvas, { anisotropy })),
    rugMap: track(configureTexture(rgColor.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    doorMap: track(configureTexture(drColor.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    doorBump: track(configureTexture(drBump.canvas, { anisotropy })),
    paintingMap: track(configureTexture(ptgCanvas.canvas, { colorSpace: THREE.SRGBColorSpace, anisotropy })),
    knurlBump: track(configureTexture(knurl.canvas, { anisotropy, repeatX: 2, repeatY: 1 })),
    flameSprite: track(
      configureTexture(flameC.canvas, {
        colorSpace: THREE.SRGBColorSpace,
        anisotropy: 1,
        wrap: THREE.ClampToEdgeWrapping,
        isSprite: true,
      }),
    ),
    dustSprite: track(
      configureTexture(dustC.canvas, {
        colorSpace: THREE.SRGBColorSpace,
        anisotropy: 1,
        wrap: THREE.ClampToEdgeWrapping,
        isSprite: true,
      }),
    ),
    dispose: () => {
      disposables.forEach((t) => t.dispose());
    },
  };
}
