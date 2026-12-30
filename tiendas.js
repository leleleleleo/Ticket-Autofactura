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
    campos: [{ k: 'ticket', et: 'Número de orden', ayuda: 'Los últimos números vienen en blanco sobre negro: revísalos', re: /Orden\D{0,4}(\d{3,10})/i, ok: /^\d{7}$/, revisar: true },
      { k: 'sucursal', et: 'Sucursal', re: /Suc[.,:]?\s*,?\s*((?:[A-ZÁÉÍÓÚÑ][a-záéíóúñ]{2,}[ ]?){1,4})/, ok: /.{3,}/ }],
    vence: finDeMes, oficial: 'El ticket dice que solo se factura hasta el último día del mes.' },
  { id: 'liverpool', nombre: 'Liverpool', re: /liverpool/i, portal: 'https://facturacionclientes.liverpool.com.mx/',
    campos: [{ k: 'codigo', et: 'Código de facturación', ayuda: 'Son 20 caracteres. Cuidado con O y 0, I y 1', re: /\b(?!TERM)([A-Z0-9]{4,6}(?:[ ]+[A-Z0-9]{4,6}){3})\b/, ok: /^[A-Z0-9]{20}$/, revisar: true }],
    vence: f => mismoAnio(f, 30) },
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
  { id: 'otra', nombre: 'Otra tienda', re: /$^/, portal: '',
    campos: [{ k: 'folio', et: 'Folio o código para facturar', re: /(?:Folio|Ticket|Transacci[oó]n)\D{0,6}([A-Z0-9-]{3,25})/i, ok: /.{2,}/ },
      { k: 'pagina', et: 'Página para facturar', opcional: true, re: /((?:https?:\/\/|www\.|factura[a-z]*\.)[^\s|]{4,80})/i, ok: /\w\.\w/ }],
    vence: finDeMes },
];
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
    if (!/\btotal\b/i.test(l) || /sub\s*total|art[ií]culo|ahorr|descuento/i.test(l)) continue;
    for (const m of l.matchAll(/(\d{1,3}(?:[,. ]\d{3})+|\d+)[.,]\s?(\d{2})(?!\d)/g)) montos.push(Number(m[1].replace(/\D/g, '') + '.' + m[2]));
  }
  return montos.length ? Math.max(...montos) : 0;
}
const limpiar = (c, v) => {
  v = v.trim().replace(/[\s.,;:|]+$/, '');
  return c.k === 'codigo' || c.k === 'itu' || (c.k === 'ticket') ? v.replace(/\s+/g, '') : v;
};
export function leerCampos(id, texto) {
  const o = {};
  for (const c of tienda(id).campos) { const m = texto.match(c.re); o[c.k] = m ? limpiar(c, m[1]) : ''; }
  return o;
}
// Junta dos lecturas. dudas: datos en los que no coincidieron.
export function juntar(id, textos) {
  const campos = {}, dudas = [], l = textos.map(x => leerCampos(id, x));
  for (const c of tienda(id).campos) {
    const v = l.map(o => o[c.k]).filter(Boolean), bien = v.filter(x => c.ok.test(x));
    campos[c.k] = bien[0] || v[0] || '';
    if (new Set(v).size > 1) dudas.push(c.k);
  }
  return { campos, dudas };
}
export function leerTextos(textos) {
  const id = (textos.map(x => TIENDAS.find(t => t.re.test(x))).find(Boolean) || tienda('otra')).id;
  const totales = textos.map(buscarTotal).filter(Boolean), fechas = textos.map(buscarFecha).filter(Boolean);
  const r = juntar(id, textos);
  if (new Set(totales).size > 1) r.dudas.push('total');
  if (new Set(fechas).size > 1) r.dudas.push('fecha');
  return { tienda: id, fecha: fechas[0] || '', total: totales[0] || 0, ...r };
}
export const conDuda = (c, v) => !!v && !c.ok.test(v);

export const REGIMENES = { 601: 'General de Ley Personas Morales', 603: 'Personas Morales con Fines no Lucrativos', 605: 'Sueldos y Salarios', 606: 'Arrendamiento', 607: 'Enajenación o Adquisición de Bienes', 608: 'Demás ingresos', 610: 'Residentes en el Extranjero', 611: 'Dividendos', 612: 'Actividades Empresariales y Profesionales', 614: 'Ingresos por intereses', 615: 'Obtención de premios', 616: 'Sin obligaciones fiscales', 620: 'Sociedades Cooperativas de Producción', 621: 'Incorporación Fiscal', 622: 'Actividades Agrícolas, Ganaderas, Silvícolas y Pesqueras', 623: 'Opcional para Grupos de Sociedades', 624: 'Coordinados', 625: 'Plataformas Tecnológicas', 626: 'Simplificado de Confianza (RESICO)' };
export const USOS = { G01: 'Adquisición de mercancías', G03: 'Gastos en general', I01: 'Construcciones', I02: 'Mobiliario y equipo de oficina', I04: 'Equipo de cómputo', I08: 'Otra maquinaria y equipo', D01: 'Honorarios médicos y gastos hospitalarios', D02: 'Gastos médicos por incapacidad', D10: 'Colegiaturas', S01: 'Sin efectos fiscales' };
