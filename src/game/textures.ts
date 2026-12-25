import * as THREE from 'three';

export interface MonochromeTextureSet {
  wetAsphaltMap: THREE.CanvasTexture;
  wetAsphaltRough: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  towerFacadeMap: THREE.CanvasTexture;
  towerFacadeEmissive: THREE.CanvasTexture;
  metroTileMap: THREE.CanvasTexture;
  steelGrateMap: THREE.CanvasTexture;
  corporateFloorMap: THREE.CanvasTexture;
  corporateFloorRough: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  lightConeMap: THREE.CanvasTexture;
  steamPuffMap: THREE.CanvasTexture;
  signCache: Map<string, THREE.CanvasTexture>;
  disposeAll: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function configureRepeat(
  tex: THREE.CanvasTexture,
  rx: number,
  ry: number,
  isColor: boolean,
  anisotropy: number
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createMonochromeTextures(maxAnisotropy: number): MonochromeTextureSet {
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));
  const created: THREE.Texture[] = [];
  const signCache = new Map<string, THREE.CanvasTexture>();

  // 1. Wet asphalt / Parisian brutalist stone paving + puddle roughness mask
  const [asphC, asphCtx] = makeCanvas(512, 512);
  const [asphRC, asphRCtx] = makeCanvas(512, 512);
  const r1 = seededRand(1042);

  asphCtx.fillStyle = '#181818';
  asphCtx.fillRect(0, 0, 512, 512);
  asphRCtx.fillStyle = '#a8a8a8';
  asphRCtx.fillRect(0, 0, 512, 512);

  // Subtle paved slab grid
  asphCtx.strokeStyle = '#090909';
  asphCtx.lineWidth = 2;
  for (let i = 0; i <= 512; i += 64) {
    asphCtx.beginPath();
    asphCtx.moveTo(i, 0);
    asphCtx.lineTo(i, 512);
    asphCtx.stroke();
    asphCtx.beginPath();
    asphCtx.moveTo(0, i);
    asphCtx.lineTo(512, i);
    asphCtx.stroke();
  }

  // Grain & aggregate noise strictly monochrome
  for (let i = 0; i < 4500; i++) {
    const x = r1() * 512;
    const y = r1() * 512;
    const v = 16 + Math.floor(r1() * 38);
    asphCtx.fillStyle = `rgb(${v},${v},${v})`;
    asphCtx.fillRect(x, y, 2, 2);
  }

  // Glossy black rain puddles in roughness map (dark = mirror wet, bright = matte dry)
  for (let i = 0; i < 16; i++) {
    const px = r1() * 512;
    const py = r1() * 512;
    const pr = 40 + r1() * 90;
    const grad = asphRCtx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    grad.addColorStop(0, 'rgba(12,12,12,0.95)');
    grad.addColorStop(0.65, 'rgba(35,35,35,0.65)');
    grad.addColorStop(1, 'rgba(168,168,168,0)');
    asphRCtx.fillStyle = grad;
    asphRCtx.beginPath();
    asphRCtx.arc(px, py, pr, 0, Math.PI * 2);
    asphRCtx.fill();

    // Slightly darker wet albedo tint
    const g2 = asphCtx.createRadialGradient(px, py, pr * 0.1, px, py, pr);
    g2.addColorStop(0, 'rgba(6,6,6,0.65)');
    g2.addColorStop(1, 'rgba(24,24,24,0)');
    asphCtx.fillStyle = g2;
    asphCtx.beginPath();
    asphCtx.arc(px, py, pr, 0, Math.PI * 2);
    asphCtx.fill();
  }

  const wetAsphaltMap = configureRepeat(new THREE.CanvasTexture(asphC), 8, 8, true, aniso);
  const wetAsphaltRough = configureRepeat(new THREE.CanvasTexture(asphRC), 8, 8, false, aniso);
  created.push(wetAsphaltMap, wetAsphaltRough);

  // 2. Brutalist board-formed concrete
  const [concC, concCtx] = makeCanvas(512, 512);
  const [concBC, concBCtx] = makeCanvas(512, 512);
  const r2 = seededRand(2029);

  concCtx.fillStyle = '#3a3a3a';
  concCtx.fillRect(0, 0, 512, 512);
  concBCtx.fillStyle = '#808080';
  concBCtx.fillRect(0, 0, 512, 512);

  // Horizontal panel seams & tie holes
  for (let y = 0; y < 512; y += 64) {
    const shade = 44 + Math.floor(r2() * 34);
    concCtx.fillStyle = `rgb(${shade},${shade},${shade})`;
    concCtx.fillRect(0, y, 512, 62);
    concCtx.fillStyle = '#141414';
    concCtx.fillRect(0, y + 62, 512, 2);
    concBCtx.fillStyle = '#202020';
    concBCtx.fillRect(0, y + 62, 512, 2);

    for (let x = 64; x < 512; x += 128) {
      concCtx.fillStyle = '#111111';
      concCtx.beginPath();
      concCtx.arc(x, y + 32, 3, 0, Math.PI * 2);
      concCtx.fill();
      concBCtx.fillStyle = '#101010';
      concBCtx.beginPath();
      concBCtx.arc(x, y + 32, 3, 0, Math.PI * 2);
      concBCtx.fill();
    }
  }
  // Vertical rain streaks
  for (let i = 0; i < 140; i++) {
    const x = r2() * 512;
    const w = 1 + r2() * 3;
    const h = 40 + r2() * 240;
    const y = r2() * 350;
    const dark = r2() > 0.35;
    concCtx.fillStyle = dark ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.08)';
    concCtx.fillRect(x, y, w, h);
  }

  const concreteMap = configureRepeat(new THREE.CanvasTexture(concC), 2, 2, true, aniso);
  const concreteBump = configureRepeat(new THREE.CanvasTexture(concBC), 2, 2, false, aniso);
  created.push(concreteMap, concreteBump);

  // 3. Stark brutalist skyscraper window facade (Renaissance high-contrast look)
  const [twC, twCtx] = makeCanvas(512, 512);
  const [twEC, twECtx] = makeCanvas(512, 512);
  const r3 = seededRand(8871);

  twCtx.fillStyle = '#0c0c0c';
  twCtx.fillRect(0, 0, 512, 512);
  twECtx.fillStyle = '#000000';
  twECtx.fillRect(0, 0, 512, 512);

  // Vertical concrete mullions
  for (let x = 0; x < 512; x += 32) {
    twCtx.fillStyle = '#252525';
    twCtx.fillRect(x, 0, 5, 512);
  }
  // Horizontal ribbon windows
  for (let row = 0; row < 24; row++) {
    const y = row * 21 + 4;
    const bandLit = r3() > 0.55;
    for (let col = 0; col < 16; col++) {
      const x = col * 32 + 7;
      const lit = bandLit ? r3() > 0.28 : r3() > 0.82;
      if (lit) {
        const lum = r3() > 0.4 ? 235 : 155;
        twCtx.fillStyle = `rgb(${lum},${lum},${lum})`;
        twCtx.fillRect(x, y, 22, 10);
        twECtx.fillStyle = `rgb(${lum},${lum},${lum})`;
        twECtx.fillRect(x, y, 22, 10);
      } else {
        twCtx.fillStyle = '#141414';
        twCtx.fillRect(x, y, 22, 10);
      }
    }
    twCtx.fillStyle = '#333333';
    twCtx.fillRect(0, y + 12, 512, 2);
  }

  const towerFacadeMap = configureRepeat(new THREE.CanvasTexture(twC), 1, 2, true, aniso);
  const towerFacadeEmissive = configureRepeat(new THREE.CanvasTexture(twEC), 1, 2, true, aniso);
  created.push(towerFacadeMap, towerFacadeEmissive);

  // 4. Metro ceramic tile wall with stark horizontal graphic stripe
  const [mtC, mtCtx] = makeCanvas(512, 512);
  mtCtx.fillStyle = '#d8d8d8';
  mtCtx.fillRect(0, 0, 512, 512);
  mtCtx.strokeStyle = '#606060';
  mtCtx.lineWidth = 2;
  for (let y = 0; y < 512; y += 32) {
    const offset = (y / 32) % 2 === 0 ? 0 : 32;
    for (let x = -32; x < 544; x += 64) {
      mtCtx.strokeRect(x + offset, y, 64, 32);
    }
  }
  // Brutalist black signage stripe
  mtCtx.fillStyle = '#0d0d0d';
  mtCtx.fillRect(0, 190, 512, 74);
  mtCtx.fillStyle = '#ffffff';
  mtCtx.fillRect(0, 184, 512, 4);
  mtCtx.fillRect(0, 266, 512, 4);
  // Subtle grime at bottom
  const gGrad = mtCtx.createLinearGradient(0, 340, 0, 512);
  gGrad.addColorStop(0, 'rgba(0,0,0,0)');
  gGrad.addColorStop(1, 'rgba(0,0,0,0.55)');
  mtCtx.fillStyle = gGrad;
  mtCtx.fillRect(0, 340, 512, 172);
  const metroTileMap = configureRepeat(new THREE.CanvasTexture(mtC), 3, 1, true, aniso);
  created.push(metroTileMap);

  // 5. Industrial ribbed steel grating
  const [stC, stCtx] = makeCanvas(256, 256);
  stCtx.fillStyle = '#1b1b1b';
  stCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 16) {
    stCtx.fillStyle = '#383838';
    stCtx.fillRect(0, y, 256, 5);
    stCtx.fillStyle = '#525252';
    stCtx.fillRect(0, y, 256, 1);
  }
  for (let x = 0; x < 256; x += 32) {
    stCtx.fillStyle = '#2d2d2d';
    stCtx.fillRect(x, 0, 6, 256);
  }
  const steelGrateMap = configureRepeat(new THREE.CanvasTexture(stC), 6, 6, true, aniso);
  created.push(steelGrateMap);

  // 6. Corporate HQ reflective architectural stone floor
  const [cpC, cpCtx] = makeCanvas(512, 512);
  const [cpRC, cpRCtx] = makeCanvas(512, 512);
  const r4 = seededRand(4411);
  cpCtx.fillStyle = '#111111';
  cpCtx.fillRect(0, 0, 512, 512);
  cpRCtx.fillStyle = '#2c2c2c';
  cpRCtx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const light = (row + col) % 2 === 0;
      cpCtx.fillStyle = light ? '#c8c8c8' : '#181818';
      cpCtx.fillRect(col * 128 + 2, row * 128 + 2, 124, 124);
      cpRCtx.fillStyle = light ? '#262626' : '#181818';
      cpRCtx.fillRect(col * 128 + 2, row * 128 + 2, 124, 124);
      // Subtle vein
      cpCtx.strokeStyle = light ? 'rgba(0,0,0,0.12)' : 'rgba(255,255,255,0.09)';
      cpCtx.lineWidth = 1.5;
      cpCtx.beginPath();
      cpCtx.moveTo(col * 128 + r4() * 80, row * 128);
      cpCtx.lineTo(col * 128 + 40 + r4() * 80, row * 128 + 128);
      cpCtx.stroke();
    }
  }
  const corporateFloorMap = configureRepeat(new THREE.CanvasTexture(cpC), 5, 5, true, aniso);
  const corporateFloorRough = configureRepeat(new THREE.CanvasTexture(cpRC), 5, 5, false, aniso);
  created.push(corporateFloorMap, corporateFloorRough);

  // 7. Soft contact shadow radial decal
  const [csC, csCtx] = makeCanvas(128, 128);
  const csGrad = csCtx.createRadialGradient(64, 64, 4, 64, 64, 60);
  csGrad.addColorStop(0, 'rgba(0,0,0,0.82)');
  csGrad.addColorStop(0.55, 'rgba(0,0,0,0.38)');
  csGrad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = csGrad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(csC);
  contactShadowMap.colorSpace = THREE.SRGBColorSpace;
  created.push(contactShadowMap);

  // 8. Volumetric lamp light cone fade
  const [lcC, lcCtx] = makeCanvas(128, 256);
  const lcGrad = lcCtx.createLinearGradient(0, 0, 0, 256);
  lcGrad.addColorStop(0, 'rgba(255,255,255,0.34)');
  lcGrad.addColorStop(0.4, 'rgba(255,255,255,0.12)');
  lcGrad.addColorStop(1, 'rgba(255,255,255,0)');
  lcCtx.fillStyle = lcGrad;
  lcCtx.fillRect(0, 0, 128, 256);
  const lightConeMap = new THREE.CanvasTexture(lcC);
  lightConeMap.colorSpace = THREE.SRGBColorSpace;
  created.push(lightConeMap);

  // 9. Soft steam/smoke puff
  const [smC, smCtx] = makeCanvas(128, 128);
  const smGrad = smCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  smGrad.addColorStop(0, 'rgba(235,235,235,0.5)');
  smGrad.addColorStop(0.5, 'rgba(180,180,180,0.18)');
  smGrad.addColorStop(1, 'rgba(120,120,120,0)');
  smCtx.fillStyle = smGrad;
  smCtx.fillRect(0, 0, 128, 128);
  const steamPuffMap = new THREE.CanvasTexture(smC);
  steamPuffMap.colorSpace = THREE.SRGBColorSpace;
  created.push(steamPuffMap);

  return {
    wetAsphaltMap,
    wetAsphaltRough,
    concreteMap,
    concreteBump,
    towerFacadeMap,
    towerFacadeEmissive,
    metroTileMap,
    steelGrateMap,
    corporateFloorMap,
    corporateFloorRough,
    contactShadowMap,
    lightConeMap,
    steamPuffMap,
    signCache,
    disposeAll: () => {
      created.forEach((t) => t.dispose());
      signCache.forEach((t) => t.dispose());
      signCache.clear();
    },
  };
}

export function getSignTexture(
  textures: MonochromeTextureSet,
  title: string,
  subtitle?: string,
  inverted = false
): THREE.CanvasTexture {
  const key = `${title}|${subtitle ?? ''}|${inverted}`;
  const cached = textures.signCache.get(key);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(512, 192);
  ctx.fillStyle = inverted ? '#f2f2f2' : '#080808';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = inverted ? '#111111' : '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.strokeRect(10, 10, 492, 172);

  ctx.fillStyle = inverted ? '#080808' : '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 44px Georgia, serif';
  ctx.fillText(title.toUpperCase(), 256, subtitle ? 78 : 96, 460);

  if (subtitle) {
    ctx.fillStyle = inverted ? '#444444' : '#b8b8b8';
    ctx.font = '500 22px monospace';
    ctx.fillText(subtitle.toUpperCase(), 256, 134, 450);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textures.signCache.set(key, tex);
  return tex;
}
