// Prepara la foto y la lee en el mismo celular. La foto no se manda a ningún servicio de lectura.
const lienzo = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const aJpeg = c => new Promise((si, no) => c.toBlob(b => b ? si(b) : no(new Error('No se pudo preparar la foto')), 'image/jpeg', .82));

async function abrir(archivo) {
  const url = URL.createObjectURL(archivo);
  try { const i = new Image(); i.src = url; await i.decode(); return i; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
}
function escalar(img, lado) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, k = Math.min(1, lado / Math.max(w, h));
  const c = lienzo(Math.round(w * k), Math.round(h * k));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c;
}
// Encuentra la franja clara más ancha (el papel) y la inclinación de su centro.
function papel(c) {
  const W = c.width, H = c.height, p = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  const claro = (x, y) => { const i = (y * W + x) * 4; return Math.min(p[i], p[i + 1], p[i + 2]) > 130; };
  const col = new Float32Array(W);
  for (let y = 0; y < H; y += 3) for (let x = 0; x < W; x++) if (claro(x, y)) col[x] += 3 / H;
  let a = 0, b = 0, s = -1;
  for (let x = 0; x <= W; x++) { const si = x < W && col[x] > .25; if (si && s < 0) s = x; if (!si && s >= 0) { if (x - s > b - a) { a = s; b = x; } s = -1; } }
  if (b - a < W * .08) return null;
  const m = Math.round((b - a) * .15), x0 = Math.max(0, a - m), x1 = Math.min(W, b + m), ys = [], xs = [];
  let y0 = -1, y1 = 0;
  for (let y = 0; y < H; y += 3) {
    let n = 0, suma = 0;
    for (let x = x0; x < x1; x += 2) if (claro(x, y)) { n += 2; suma += 2 * x; }
    if (n > (b - a) * .4) { if (y0 < 0) y0 = y; y1 = y; ys.push(y); xs.push(suma / n); }
  }
  if (y1 - y0 < 60) return null;
  const my = ys.reduce((q, v) => q + v, 0) / ys.length, mx = xs.reduce((q, v) => q + v, 0) / xs.length;
  let n = 0, d = 0; ys.forEach((y, i) => { n += (y - my) * (xs[i] - mx); d += (y - my) ** 2; });
  return { a: x0, b: x1, y0, y1: y1 + 3, angulo: Math.atan(n / d) };
}
// Endereza, recorta, agranda y quita sombras.
function recortar(c, ancho) {
  let z = papel(c);
  if (z && Math.abs(z.angulo) > .008 && Math.abs(z.angulo) < .35) {
    const r = lienzo(c.width, c.height), g = r.getContext('2d', { willReadFrequently: true });
    g.translate(c.width / 2, c.height / 2); g.rotate(z.angulo); g.drawImage(c, -c.width / 2, -c.height / 2);
    c = r; z = papel(c);
  }
  z ??= { a: 0, b: c.width, y0: 0, y1: c.height };
  const w = z.b - z.a, h = z.y1 - z.y0, k = Math.min(3, Math.max(.5, ancho / w)), o = lienzo(Math.round(w * k), Math.round(h * k)), q = o.getContext('2d', { willReadFrequently: true });
  q.imageSmoothingQuality = 'high'; q.drawImage(c, z.a, z.y0, w, h, 0, 0, o.width, o.height);
  const im = q.getImageData(0, 0, o.width, o.height), d = im.data, W = o.width, H = o.height;
  // Brillo del papel por cuadros: el percentil alto de cada zona
  const T = 40, cx = Math.ceil(W / T), cy = Math.ceil(H / T), luz = new Float32Array(cx * cy);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    const v = [];
    for (let y = j * T; y < Math.min(H, j * T + T); y += 4) for (let x = i * T; x < Math.min(W, i * T + T); x += 4) { const n = (y * W + x) * 4; v.push(d[n] * .3 + d[n + 1] * .59 + d[n + 2] * .11); }
    v.sort((m, n) => m - n); luz[j * cx + i] = v[Math.floor(v.length * .85)];
  }
  const L = (i, j) => luz[Math.max(0, Math.min(cy - 1, j)) * cx + Math.max(0, Math.min(cx - 1, i))];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / T - .5, v = y / T - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, e = v - j, n = (y * W + x) * 4;
    const fondo = (L(i, j) * (1 - f) + L(i + 1, j) * f) * (1 - e) + (L(i, j + 1) * (1 - f) + L(i + 1, j + 1) * f) * e;
    const gris = (d[n] * .3 + d[n + 1] * .59 + d[n + 2] * .11) / Math.max(60, fondo);
    d[n] = d[n + 1] = d[n + 2] = Math.max(0, Math.min(255, (gris - .35) / .6 * 255));
  }
  q.putImageData(im, 0, 0);
  return o;
}

export async function prepararFoto(archivo) {
  const img = await abrir(archivo);
  const grande = escalar(img, 2400);
  // Dos tamaños: si las dos lecturas no coinciden, el dato se marca para revisar.
  const paraLeer = [recortar(grande, 1000), recortar(grande, 1500)];
  return { blob: await aJpeg(escalar(img, 1800)), vista: await aJpeg(paraLeer[0]), paraLeer };
}

let trabajador, avance = () => {};
function cargarLector() {
  return trabajador ??= (async () => {
    if (!window.Tesseract) await new Promise((si, no) => { const s = document.createElement('script'); s.src = 'vendor/ocr/tesseract.min.js'; s.onload = si; s.onerror = () => no(new Error('No cargó el lector')); document.head.append(s); });
    const base = new URL('vendor/ocr', document.baseURI).href;
    const w = await Tesseract.createWorker('spa', 1, { workerPath: base + '/worker.min.js', corePath: base, langPath: base, workerBlobURL: false,
      logger: m => { if (m.status === 'recognizing text') avance(m.progress); } });
    await w.setParameters({ tessedit_pageseg_mode: '6' });
    return w;
  })().catch(e => { trabajador = null; throw e; });
}
export async function leerFoto(lista, alAvanzar) {
  const w = await cargarLector(), textos = [];
  for (const c of lista) { avance = p => alAvanzar((textos.length + p) / lista.length); textos.push((await w.recognize(c)).data.text); }
  return textos;
}
