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
  const hist = new Float64Array(256); let N = 0, S = 0;
  for (let i = 0; i < p.length; i += 44) { const v = Math.min(p[i], p[i + 1], p[i + 2]); hist[v]++; N++; S += v; }
  let corte = 130, mejor = 0, n0 = 0, s0 = 0;
  for (let v = 0; v < 255; v++) { n0 += hist[v]; s0 += v * hist[v]; if (!n0 || n0 === N) continue; const e = n0 * (N - n0) * (s0 / n0 - (S - s0) / (N - n0)) ** 2; if (e > mejor) { mejor = e; corte = v; } }
  const claro = (x, y) => { const i = (y * W + x) * 4; return Math.min(p[i], p[i + 1], p[i + 2]) > corte; };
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
function recortar(c, ancho, fijo) {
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
  const g = new Float32Array(W * H), h2 = new Uint32Array(200);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const u = x / T - .5, v = y / T - .5, i = Math.floor(u), j = Math.floor(v), f = u - i, e = v - j, n = (y * W + x) * 4;
    const fondo = (L(i, j) * (1 - f) + L(i + 1, j) * f) * (1 - e) + (L(i, j + 1) * (1 - f) + L(i + 1, j + 1) * f) * e;
    const r = (d[n] * .3 + d[n + 1] * .59 + d[n + 2] * .11) / Math.max(20, fondo);
    g[y * W + x] = r;
    if (x > W * .3 && x < W * .7) h2[Math.max(0, Math.min(199, Math.round(r * 150)))]++;
  }
  // Tinta: el 3 % más oscuro del centro. Así una foto borrosa también queda en negro.
  let tinta = 0, c3 = 0; const tot = h2.reduce((q, v) => q + v, 0) * .03;
  while (tinta < 120 && (c3 += h2[tinta]) < tot) tinta++;
  const neg = fijo ? .35 : Math.max(.2, Math.min(.8, tinta / 150)), bla = fijo ? .95 : .97;
  for (let i = 0; i < g.length; i++) { const v = Math.max(0, Math.min(255, (g[i] - neg) / (bla - neg) * 255)); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; }
  q.putImageData(im, 0, 0);
  return o;
}

export async function prepararFoto(archivo) {
  const img = await abrir(archivo);
  return { blob: await aJpeg(escalar(img, 1800)), img };
}
function girar(c, grados) {
  if (!grados) return c;
  const l = grados % 180 !== 0, o = lienzo(l ? c.height : c.width, l ? c.width : c.height), g = o.getContext('2d', { willReadFrequently: true });
  g.translate(o.width / 2, o.height / 2); g.rotate(grados * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

// ---------- códigos de barras y QR ----------
let barras;
const cargarBarras = () => barras ??= new Promise((si, no) => {
  const s = document.createElement('script'); s.src = 'vendor/barras/lector.js';
  s.onload = () => { ZXingWASM.prepareZXingModule({ overrides: { locateFile: f => new URL('vendor/barras/' + f, document.baseURI).href } }); si(ZXingWASM); };
  s.onerror = () => { barras = null; no(new Error('No cargó el lector de códigos')); };
  document.head.append(s);
});
async function leerBarras(img, basta) {
  const Z = await cargarBarras(), hallados = new Set(), todo = escalar(img, 4032);
  const ver = async c => {
    const r = await Z.readBarcodes(c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height), { tryHarder: true, tryRotate: true, formats: ['Code93', 'Code128', 'ITF', 'QRCode'] });
    r.forEach(x => x.isValid !== false && x.text && hallados.add(x.text));
    return basta([...hallados]);
  };
  if (await ver(todo)) return [...hallados];
  // Por partes y ampliado: los códigos chicos necesitan más tamaño
  const W = todo.width, H = todo.height, lado = Math.round(Math.max(W, H) / 2.6), paso = Math.round(lado * .62), fin = Date.now() + 6000;
  for (const k of [2, 3]) for (let y = 0; y < H - lado * .3; y += paso) for (let x = 0; x < W - lado * .3; x += paso) {
    const w = Math.min(lado, W - x), h = Math.min(lado, H - y), o = lienzo(w * k, h * k), g = o.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingQuality = 'high'; g.drawImage(todo, x, y, w, h, 0, 0, o.width, o.height);
    if (await ver(o) || Date.now() > fin) return [...hallados];
  }
  return [...hallados];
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
// Voltea los recuadros negros con números blancos, para leerlos como el resto.
function voltearNegro(c) {
  const g = c.getContext('2d'), im = g.getImageData(0, 0, c.width, c.height), d = im.data, W = c.width, H = c.height;
  // Cuadritos con mucha tinta que se tocan entre sí. El texto normal no llega a esa densidad.
  const t = Math.max(3, Math.round(H * .045)), cx = Math.ceil(W / t), cy = Math.ceil(H / t), lleno = new Uint8Array(cx * cy);
  for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
    let n = 0, m = 0;
    for (let y = Math.max(0, (j - 1) * t); y < Math.min(H, (j + 2) * t); y += 2) for (let x = Math.max(0, (i - 1) * t); x < Math.min(W, (i + 2) * t); x += 2) { m++; if (d[(y * W + x) * 4] < 110) n++; }
    lleno[j * cx + i] = n / m > .5 ? 1 : 0;
  }
  for (let s = 0; s < lleno.length; s++) if (lleno[s] === 1) {
    const cola = [s]; lleno[s] = 2; let a = cx, b = 0, e = cy, f = 0;
    while (cola.length) { const p = cola.pop(), i = p % cx, j = (p - i) / cx; a = Math.min(a, i); b = Math.max(b, i); e = Math.min(e, j); f = Math.max(f, j);
      for (const [q, r] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (q >= 0 && r >= 0 && q < cx && r < cy && lleno[r * cx + q] === 1) { lleno[r * cx + q] = 2; cola.push(r * cx + q); } }
    const w = (b - a + 1) * t, h = (f - e + 1) * t;
    if (a < 1 || e < 1 || b > cx - 2 || f > cy - 2 || h > H * .6 || h < H * .08 || w < h * .8) continue; // sombras y orillas
    // Ajusta el recuadro a la tinta: renglones y columnas mayormente negros en su orilla
    let x0 = a * t - t, x1 = (b + 1) * t + t, y0 = e * t - t, y1 = (f + 1) * t + t;
    const col = x => { let n = 0; for (let y = e * t; y < (f + 1) * t; y++) n += d[(y * W + x) * 4] < 110; return n / h; }, fil = y => { let n = 0; for (let x = a * t; x < (b + 1) * t; x++) n += d[(y * W + x) * 4] < 110; return n / w; };
    x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(W - 1, x1); y1 = Math.min(H - 1, y1);
    while (x0 < x1 && col(x0) < .5) x0++; while (x1 > x0 && col(x1) < .5) x1--; while (y0 < y1 && fil(y0) < .5) y0++; while (y1 > y0 && fil(y1) < .5) y1--;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const n = (y * W + x) * 4; d[n] = d[n + 1] = d[n + 2] = 255 - d[n]; }
  }
  g.putImageData(im, 0, 0);
}
// Acerca una zona del ticket, a partir del renglón que cumple z.titulo, y la lee aparte.
// desde y alto se miden en renglones; ancho 0 usa todo el ancho.
async function acercar(w, c, renglones, z) {
  const i = renglones.findIndex(l => z.titulo.test(l.text)); if (i < 0) return [];
  const { x0, x1, y0, y1 } = renglones[i].bbox, alto = Math.max(12, Math.min(y1 - y0, c.width / 18)), r = [], ancho = z.ancho ? alto * z.ancho : c.width;
  const y = Math.max(0, y1 + alto * z.desde), x = z.ancho ? Math.max(0, (x0 + x1) / 2 - ancho / 2) : 0, W = Math.min(c.width - x, ancho), H = Math.min(alto * z.alto, c.height - y);
  if (H < alto || W < alto * 5) return [];
  const ver = lienzo(700, Math.round(700 * H / W)); ver.getContext('2d').drawImage(c, x, y, W, H, 0, 0, ver.width, ver.height); r.vista = ver.toDataURL('image/jpeg', .85);
  await w.setParameters({ tessedit_char_whitelist: z.letras });
  for (const px of [34, 46, 60]) {
    const k = px / alto, o = lienzo(Math.round(W * k), Math.round(H * k)), g = o.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, o.width, o.height); g.imageSmoothingQuality = 'high';
    g.drawImage(c, x, y, W, H, 0, 0, o.width, o.height);
    if (z.negativo) voltearNegro(o);
    r.push((await w.recognize(o)).data.text);
  }
  await w.setParameters({ tessedit_char_whitelist: '' });
  return r;
}
const COMUNES = /total|fecha|venta|ticket|m[eé]xico|monterrey|gracias|compra|tarjeta|c\.p\.|importe|caja|factura/gi;
// zonas(textos, barras): qué datos conviene leer de cerca. basta(barras): si ya no hacen falta más códigos.
export async function leerFoto(img, alAvanzar, zonas = () => ({}), basta = () => false) {
  let hallados = [];
  try { hallados = await leerBarras(img, basta); } catch (e) { console.error(e); }
  alAvanzar(.1);
  const w = await cargarLector(), base = escalar(img, 2400), textos = [], hojas = [], cerca = {}, vistas = {};
  const leer = async (c, de, a) => {
    avance = p => alAvanzar(de + (a - de) * p);
    const { data } = await w.recognize(c, {}, { text: true, blocks: true });
    return { texto: data.text, hoja: (data.blocks || []).flatMap(b => b.paragraphs.flatMap(p => p.lines)), nota: (data.text.match(COMUNES) || []).length };
  };
  // Si la foto está de lado o de cabeza, se prueba girada
  let mejor = null;
  for (const g of [0, 180, 90, 270]) {
    const recta = girar(base, g), c = recortar(recta, 1000, true), r = await leer(c, .1, .35);
    if (!mejor || r.nota > mejor.nota) mejor = { ...r, recta, c };
    if (r.nota >= 4) break;
  }
  const lista = [mejor.c, recortar(mejor.recta, 1500, true), recortar(mejor.recta, 1200)];
  textos.push(mejor.texto); hojas.push(mejor.hoja);
  for (let i = 1; i < 3; i++) { const r = await leer(lista[i], .1 + .25 * i, .35 + .25 * i); textos.push(r.texto); hojas.push(r.hoja); }
  avance = () => {};
  for (const [k, z] of Object.entries(zonas(textos, hallados))) {
    cerca[k] = [];
    for (let i = 1; i < lista.length; i++) { const r = await acercar(w, lista[i], hojas[i], z); cerca[k].push(...r); vistas[k] = r.vista || vistas[k]; }
  }
  return { textos, cerca, vistas, barras: hallados, vista: await aJpeg(lista[0]) };
}
