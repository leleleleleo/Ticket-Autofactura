// Qué pide cada portal y cómo encontrarlo en el texto del ticket.
// Para agregar una tienda, copia un bloque y cambia sus datos.

const finDeMes = f => { const d = aFecha(f); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12)); };
const masDias = (f, n) => { const d = aFecha(f); d.setDate(d.getDate() + n); return iso(d); };
const mismoAnio = (f, n) => { const v = masDias(f, n), fin = f.slice(0, 4) + '-12-31'; return v < fin ? v : fin; };

export const aFecha = s => { const [a, m, d] = s.split('-').map(Number); return new Date(a, m - 1, d, 12); };
export const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const hoy = () => iso(new Date());

// ok: forma que debe tener el dato. Si no la cumple, la app lo marca para revisar.
export const TIENDAS = [
  { id: 'office-depot', nombre: 'Office Depot', re: /office\s*depot/i, portal: 'https://facturacion.officedepot.com.mx/',
    campos: [{ k: 'itu', et: 'ITU', ayuda: 'Está en la parte de abajo del ticket', re: /\bITU\b[\s:.#]*([\d ]{8,40})/i, ok: /^\d{8,30}$/ }], vence: finDeMes },
  { id: 'little-caesars', nombre: 'Little Caesars', re: /little\s*c[ae]+s[ae]r|caesars?\W*libellum/i, portal: 'https://littlecaesars.libellum.com.mx/',
    campos: [{ k: 'ticket', et: 'Número de orden', ayuda: 'El primer número del recuadro negro sale cortado: fíjate si es 5 o 6', pares: '56', zona: { titulo: /Orden/i, desde: -1.9, alto: 2.8, ancho: 17, negativo: true, letras: 'Orden0123456789 ' }, buscar: x => [...x.matchAll(/(?:Orden|rden|den)\D{0,3}((?:\d ?){6,8})/gi)].map(m => m[1].replace(/ /g, '')), ok: /^\d{7}$/, revisar: true },
      { k: 'sucursal', et: 'Sucursal', re: /Suc[.,:]?\s*,?\s*((?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}[ ]?){1,4})/, ok: /.{3,}/ }],
    vence: finDeMes, oficial: 'El ticket dice que solo se factura hasta el último día del mes.' },
  { id: 'liverpool', nombre: 'Liverpool', re: /liverpool/i, portal: 'https://facturacionclientes.liverpool.com.mx/',
    campos: [{ k: 'codigo', et: 'Código de facturación', ayuda: 'Son 20 caracteres. El 0 es angosto y termina casi en punta; la O tiene lados rectos', barra: x => /^[A-Z0-9]{20}$/.test(x) && /[A-Z]/.test(x) ? x : '', zona: { titulo: /FACTURAC/i, desde: .3, alto: 5.5, ancho: 26, letras: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ' }, buscar: codigoLiverpool, ok: /^[A-Z0-9]{20}$/, revisar: true }],
    fechaBarra: x => /^0\d{23}$/.test(x) ? `20${x.slice(1, 3)}-${x.slice(3, 5)}-${x.slice(5, 7)}` : '', vence: f => mismoAnio(f, 30) },
  { id: 'home-depot', nombre: 'Home Depot', re: /home\s*depot/i, portal: 'https://facturacion.homedepot.com.mx/',
    campos: [{ k: 'ticket', et: 'Número de ticket', ayuda: 'Son 23 dígitos, debajo del código de barras', re: /((?:\d[ ]?){20,26})/, ok: /^\d{23}$/ }],
    vence: f => mismoAnio(f, 30) },
  { id: 'petro-seven', nombre: 'Petro Seven', re: /petro\W*(seven|7)|petromax/i, portal: 'https://tarjetapetro-7.com.mx:8443/KPortalExterno/',
    campos: [{ k: 'estacion', et: 'Número de estación', re: /Estaci[oó]n\D{0,8}(\d{2,8})/i, ok: /^\d{2,8}$/ },
      { k: 'folio', et: 'Folio', re: /Folio\D{0,6}(\d{3,15})/i, ok: /^\d{3,15}$/ },
      { k: 'webid', et: 'Web ID', ayuda: 'Respeta mayúsculas y minúsculas', re: /Web\s*ID\W{0,4}([A-Za-z0-9]{3,12})/i, ok: /^[A-Za-z0-9]{3,12}$/, revisar: true }],
    vence: finDeMes },
  { id: 'oxxo-gas', nombre: 'OXXO Gas', re: /oxxo\s*gas/i, portal: 'https://facturacion.oxxogas.com/',
    campos: [{ k: 'estacion', et: 'Estación', re: /Estaci[oó]n\W{0,4}([^\n]{2,30})/i, ok: /.{2,}/ },
      { k: 'folio', et: 'Folio', re: /(?:Folio|Ticket)\D{0,6}(\d{3,15})/i, ok: /^\d{3,15}$/ }],
    vence: finDeMes },
  { id: 'walmart', nombre: 'Walmart', re: /wal\W?mart|miopinionwmx/i, portal: 'https://facturacion-clientes.walmart.com/ticket',
    campos: [{ k: 'tc', et: 'Número de ticket (TC)', ayuda: 'El número largo, arriba del código de barras', zona: { titulo: /T.?DA.{0,3}\d{4}/i, desde: -1.6, alto: 3.4, ancho: 0, letras: '0123456789#TRCDAOPES ' }, buscar: tcWalmart, ok: /^\d{20,24}$/, revisar: true },
      { k: 'tr', et: 'Transacción (TR)', ayuda: 'Son 5 números', re: /TR.?(\d{5})\s*\W?\s*$/im, ok: /^\d{5}$/ }],
    fechaTexto: x => { const m = x.match(/TS.{0,2}?(\d{2})(\d{2})(\d{2})\d{6}\b/); return m ? fechaValida(+m[3], +m[2], +m[1]) : ''; }, vence: f => masDias(f, 7) },
  { id: 'farmacia-guadalajara', nombre: 'Farmacias Guadalajara', re: /farmacia\w*\s*guadala|superfarmacia/i, portal: 'https://www.movil.farmaciasguadalajara.com/facturacion/',
    campos: [{ k: 'folio', et: 'Folio factura', barra: x => qrFarmacia(x, 'folio'), ayuda: 'Tres grupos separados por guiones', zona: { titulo: /FOLIO.{0,3}FACT|FACTURA:/i, desde: -1.5, alto: 3.4, ancho: 0, letras: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-:. ' }, buscar: folioFarmacia, ok: /^[0-9A-Z]{6}-[0-9A-Z]{6}-[0-9A-Z]{4,6}$/, revisar: true },
      { k: 'caja', et: 'Caja', barra: x => qrFarmacia(x, 'caja'), re: /CAJA\W{0,3}(\d{1,2})\b/i, ok: /^\d{1,2}$/ },
      { k: 'ticket', et: 'No. Ticket', barra: x => qrFarmacia(x, 'ticket'), re: /T.?.?KE.{0,5}?\s(\d{6})\b/i, ok: /^\d{5,7}$/ },
      { k: 'sucursal', et: 'Número de sucursal', opcional: true, barra: x => qrFarmacia(x, 'tienda'), re: /$^/, ok: /^\d+$/ }],
    fechaBarra: x => qrFarmacia(x, 'fecha'),
    // Con estos datos el portal se abre con el formulario ya lleno, igual que con el QR del ticket
    enlace: (c, fecha) => c.folio && c.caja && c.ticket ? 'https://www.movil.farmaciasguadalajara.com/facturacion/?' + new URLSearchParams({ folio: c.folio, caja: c.caja, ticket: c.ticket, fecha, ...(c.sucursal && { tienda: c.sucursal }) }) : '',
    vence: finDeMes },
  { id: 'sephora', nombre: 'Sephora', re: /sephora/i, portal: 'https://webportal02.edicomgroup.com/customers/sephoraMX',
    campos: [{ k: 'codigo', et: 'Número del código de barras', ayuda: 'Son 36 números', barra: x => /^66\d{34}$/.test(x) ? x : '', re: /\b(66(?:\d ?){34})/, ok: /^66\d{34}$/ },
      { k: 'transaccion', et: 'Transacción', barra: x => /^66\d{34}$/.test(x) ? String(Number(x.slice(15, 22))) : '', re: /Transac[\s\S]{0,60}?(\d{5})\b/i, ok: /^\d{3,7}$/ }],
    fechaBarra: x => /^66\d{34}$/.test(x) ? `${x.slice(22, 26)}-${x.slice(26, 28)}-${x.slice(28, 30)}` : '',
    vence: f => { const d = aFecha(f); return iso(new Date(d.getFullYear(), d.getMonth() + 1, 2, 12)); }, oficial: 'El ticket dice que se factura hasta el día 2 del mes siguiente.' },
  { id: 'otra', nombre: 'Otra tienda', re: /$^/, portal: '',
    campos: [{ k: 'folio', et: 'Folio o código para facturar', re: /(?:Folio|Ticket|Transacci[oó]n)\D{0,6}([A-Z0-9-]{3,25})/i, ok: /.{2,}/ },
      { k: 'pagina', et: 'Página para facturar', opcional: true, re: /((?:https?:\/\/|www\.|factura[a-z]*\.)[^\s|]{4,80})/i, ok: /\w\.\w/ }],
    vence: finDeMes },
];
// El código son 4 grupos de 5 después de «CÓDIGO DE FACTURACIÓN». Si no se ve claro, queda vacío.
function codigoLiverpool(texto) {
  const i = texto.search(/FACTURACI/i), r = [];
  for (const l of (i < 0 ? texto : texto.slice(i)).split('\n')) {
    if (/SECC|VENTA|TERM|DOCTO|TOTAL|CENTRO|FACTURA|KIOS|TIENDAS/i.test(l)) continue;
    const g = l.split(/\s+/).filter(x => /^[A-Z0-9]{3,}$/.test(x)), u = g.join('');
    if (g.length >= 3 && g.length <= 5 && u.length >= 19 && u.length <= 21 && g.every(x => x.length >= 4 && x.length <= 6)) r.push(u);
  }
  return r;
}
// El QR de la farmacia es un enlace con todos los datos. Solo se toman si es de su dominio y tienen la forma correcta.
const FORMA = { folio: /^[0-9A-Z]{6}-[0-9A-Z]{6}-[0-9A-Z]{4,6}$/, caja: /^\d{1,2}$/, ticket: /^\d{4,8}$/, fecha: /^\d{4}-\d{2}-\d{2}$/, tienda: /^\d{1,6}$/ };
function qrFarmacia(x, k) {
  try { const u = new URL(x), v = u.searchParams.get(k) || ''; return u.hostname.endsWith('.farmaciasguadalajara.com') && FORMA[k].test(v) ? v : ''; } catch { return ''; }
}
function tcWalmart(texto) {
  return texto.split('\n').flatMap(l => { const m = l.replace(/^.*?C[#H4]?/, '').replace(/ /g, '').match(/\d{20,24}/); return m ? [m[0].slice(-22)] : []; }); // lo que sobra al inicio es el signo # mal leído
}
// Tres grupos. En los primeros cuatro lugares van números, así que O, S e I son 0, 5 y 1.
function folioFarmacia(texto) {
  const n = x => x.replace(/O/g, '0').replace(/S/g, '5').replace(/I/g, '1').replace(/B/g, '8').replace(/Z/g, '2');
  return [...texto.matchAll(/([0-9A-Z]{6}) ?- ?([0-9A-Z]{6}) ?- ?([0-9A-Z]{4,6})\b/g)].map(m => `${n(m[1].slice(0, 4))}${m[1].slice(4)}-${n(m[2].slice(0, 4))}${m[2].slice(4)}-${n(m[3])}`);
}
export const tienda = id => TIENDAS.find(t => t.id === id) || TIENDAS.at(-1);

const MES = { ene: 1, jan: 1, feb: 2, mar: 3, abr: 4, apr: 4, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, sep: 9, oct: 10, nov: 11, dic: 12, dec: 12 };
const fechaValida = (a, m, d) => {
  if (a < 100) a += 2000;
  const f = new Date(a, m - 1, d, 12);
  if (f.getMonth() !== m - 1 || f.getDate() !== d) return '';
  const s = iso(f);
  return s <= hoy() && f > new Date(Date.now() - 400 * 864e5) ? s : '';
};
export function buscarFecha(t) {
  let m;
  for (m of t.matchAll(/\b(\d{1,2})[\s/.-]+([A-Za-z]{3})[a-z]*[\s/.,-]+(\d{4}|\d{2})\b/g)) { const k = MES[m[2].toLowerCase()], f = k && fechaValida(+m[3], k, +m[1]); if (f) return f; }
  for (m of t.matchAll(/\b([A-Za-z]{3})[a-z]*[\s.]+(\d{1,2})[\s,.]+(\d{4})\b/g)) { const k = MES[m[1].toLowerCase()], f = k && fechaValida(+m[3], k, +m[2]); if (f) return f; }
  for (m of t.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) { const f = fechaValida(+m[1], +m[2], +m[3]); if (f) return f; }
  for (m of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\b/g)) { const f = fechaValida(+m[3], +m[2], +m[1]); if (f) return f; }
  return '';
}
export function buscarTotal(t) {
  const montos = [];
  for (const l of t.split('\n')) {
    if (!/(?:^|[^a-z])[a-z1]?otal/i.test(l) || /sub\s*total|art[ií]culo|ahorr|descuento|bruto|sin iva/i.test(l)) continue;
    for (const m of l.matchAll(/(\d{1,3}(?:[,. ]\d{3})+|\d+)[.,-]\s?(\d{2})(?!\d)/g)) montos.push(Number(m[1].replace(/\D/g, '') + '.' + m[2]));
  }
  return montos.length ? Math.max(...montos) : 0;
}
const limpiar = (c, v) => {
  v = v.trim().replace(/[\s.,;:|]+$/, '');
  return ['codigo', 'itu', 'ticket', 'tc', 'folio'].includes(c.k) ? v.replace(/\s+/g, '') : v;
};
// Todos los valores que se encontraron para un dato, en orden.
const valores = (c, textos, cerca = []) => {
  if (c.buscar) return [...cerca, ...textos].flatMap(c.buscar);
  return textos.map(x => x.match(c.re)).filter(Boolean).map(m => limpiar(c, m[1])).filter(Boolean);
};
// Compara letra por letra los valores del mismo largo y se queda con la más repetida.
function mismoLargo(l) { const n = frecuente(l.map(x => x.length)); return l.filter(x => x.length === n); }
function votar(l) {
  return [...l[0]].map((_, i) => {
    const n = {}; l.forEach(x => n[x[i]] = (n[x[i]] || 0) + 1);
    return Object.entries(n).sort((a, b) => b[1] - a[1])[0][0];
  }).join('');
}
// Junta las lecturas. dudas: datos en los que no coincidieron.
export function juntar(id, { textos, cerca, barras = [] }) {
  const campos = {}, dudas = [], letras = {}, seguros = [];
  for (const c of tienda(id).campos) {
    const s = c.barra && barras.map(c.barra).find(Boolean);
    if (s) { campos[c.k] = s; seguros.push(c.k); continue; }
    const v = valores(c, c.buscar ? textos : [...textos, ...Object.values(cerca).flat()], cerca[c.k]), bien = mismoLargo(v.filter(x => c.ok.test(x)));
    campos[c.k] = c.buscar ? (bien.length ? votar(bien) : '') : bien[0] || v[0] || '';
    if (new Set(v).size > 1) dudas.push(c.k);
    if (c.buscar && bien.length) letras[c.k] = [...campos[c.k]].map((x, i) => [i + 1, [...new Set([x, ...bien.map(b => b[i]), ...(/[O0]/.test(x) && !c.pares ? ['O', '0'] : []), ...(c.pares?.includes(x) ? c.pares : [])])]]).filter(([, o]) => o.length > 1);
  }
  return { campos, dudas, letras, seguros };
}
const porBarra = barras => TIENDAS.find(t => t.campos.some(c => c.barra && barras.some(c.barra)));
const cual = (textos, barras = []) => (porBarra(barras) || textos.map(x => TIENDAS.find(t => t.re.test(x))).find(Boolean) || tienda('otra')).id;
export const basta = barras => !!porBarra(barras);
export const zonas = (textos, barras) => Object.fromEntries(tienda(cual(textos, barras)).campos.filter(c => c.zona && !(c.barra && barras.some(c.barra))).map(c => [c.k, c.zona]));
const frecuente = l => l.length ? [...l].sort((a, b) => l.filter(x => x === b).length - l.filter(x => x === a).length)[0] : '';
export function leerTextos(lectura) {
  const { textos, barras = [] } = lectura, id = cual(textos, barras), fb = tienda(id).fechaBarra && barras.map(tienda(id).fechaBarra).find(Boolean);
  const totales = textos.map(buscarTotal).filter(Boolean), ft = tienda(id).fechaTexto, fechas = [...(ft ? textos.map(ft) : []), ...textos.map(buscarFecha)].filter(Boolean);
  const r = juntar(id, lectura);
  if (new Set(totales).size > 1) r.dudas.push('total');
  if (!fb && new Set(fechas).size > 1) r.dudas.push('fecha');
  return { tienda: id, fecha: fb || frecuente(fechas), voucher: textos.some(x => /EVO Payments|Operado por EVO/i.test(x)) && !barras.length, total: frecuente(totales) || 0, ...r };
}
export const conDuda = (c, v) => !!v && !c.ok.test(v);

export const REGIMENES = { 601: 'General de Ley Personas Morales', 603: 'Personas Morales con Fines no Lucrativos', 605: 'Sueldos y Salarios', 606: 'Arrendamiento', 607: 'Enajenación o Adquisición de Bienes', 608: 'Demás ingresos', 610: 'Residentes en el Extranjero', 611: 'Dividendos', 612: 'Actividades Empresariales y Profesionales', 614: 'Ingresos por intereses', 615: 'Obtención de premios', 616: 'Sin obligaciones fiscales', 620: 'Sociedades Cooperativas de Producción', 621: 'Incorporación Fiscal', 622: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras', 623: 'Opcional para Grupos de Sociedades', 624: 'Coordinados', 625: 'Plataformas Tecnológicas', 626: 'Simplificado de Confianza (RESICO)' };
export const USOS = { G01: 'Adquisición de mercancías', G03: 'Gastos en general', I01: 'Construcciones', I02: 'Mobiliario y equipo de oficina', I04: 'Equipo de cómputo', I08: 'Otra maquinaria y equipo', D01: 'Honorarios médicos y gastos hospitalarios', D02: 'Gastos médicos por incapacidad', D10: 'Colegiaturas', S01: 'Sin efectos fiscales' };
