import { SUPABASE_URL, SUPABASE_KEY } from './config.js';
import { TIENDAS, tienda, leerTextos, juntar, zonas, basta, conDuda, aFecha, hoy, REGIMENES, USOS } from './tiendas.js';
import { prepararFoto, leerFoto } from './lectura.js';

const db = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const archivos = db.storage.from('archivos');
const $ = s => document.querySelector(s), V = $('#v');
const E = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
const pesos = n => Number(n).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });
const corta = f => aFecha(f).toLocaleDateString('es-MX', { day: 'numeric', month: 'short' });
const quedan = f => Math.round((aFecha(f) - aFecha(hoy())) / 864e5);

let yo = null, perfil = null, tickets = [], filtro = 'pendiente', mes = 'todo';
let pantalla = 'entrar', actual = null, borrador = null, enlaces = {}, vuelta = 0;

// ---------- avisos ----------
let reloj;
function aviso(m) { const a = $('#aviso'); clearTimeout(reloj); a.textContent = m; a.hidden = false; reloj = setTimeout(() => a.hidden = true, 5000); }
function falla(e, m) { console.error(e); aviso(navigator.onLine ? m : 'No hay internet. Intenta otra vez cuando vuelva.'); }
const pregunta = (t, p, si) => new Promise(r => {
  const d = $('#dlg');
  d.innerHTML = `<div><h2>${E(t)}</h2><p>${E(p)}</p><button class="btn" value="si">${E(si)}</button><button class="btn b" value="">Cancelar</button></div>`;
  d.returnValue = ''; d.onclick = e => { const b = e.target.closest('button'); if (b) d.close(b.value); };
  d.onclose = () => r(d.returnValue === 'si'); d.showModal();
});

// ---------- vistas ----------
const cab = (h, p = '', volver) => `<div class="top">${volver ? `<button class="txt" data-ir="${volver}">← Volver</button>` : ''}<h1>${E(h)}</h1>${p ? `<p>${E(p)}</p>` : ''}</div>`;
const faltaPerfil = () => !perfil || !perfil.rfc || !perfil.razon_social || !perfil.cp || !perfil.regimen;
function estado(t) {
  if (t.estado === 'facturado') return 'Facturado';
  if (!t.vence) return 'Sin fecha límite';
  const n = quedan(t.vence);
  if (n < 0) return '<span class="bad">Pudo vencer</span>';
  return n <= 3 ? `<span class="tag">${n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `Quedan ${n} días`}</span>` : `Quedan ${n} días`;
}
const opciones = (o, v) => Object.entries(o).map(([k, n]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${k} ${E(n)}</option>`).join('');
const NAV = { inicio: ['Tickets', '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6"/>'], agregar: ['Agregar', '<path d="M4 8h4l2-3h4l2 3h4v11H4z"/><circle cx="12" cy="13" r="3.5"/>'], resumen: ['Resumen', '<path d="M5 20V11M12 20V4M19 20v-6"/>'], perfil: ['Mis datos', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-9 16-9 16 0"/>'] };

const DOS = '<small>Lo leí de dos formas distintas. Compáralo con el ticket.</small>';

const vistas = {
  entrar: () => cab('Ticket Autofactura', 'Entra para ver tus tickets.') + `<div class="body"><form class="body" data-form="entrar">
    <label>Correo<input id="correo" type="email" autocomplete="username" required></label>
    <label>Contraseña<input id="clave" type="password" autocomplete="current-password" required></label>
    <button class="btn">Entrar</button></form><button class="btn b" data-ir="crear">Crear cuenta</button><p class="sm">¿Olvidaste tu contraseña? Pídele una nueva a quien administra la app.</p></div>`,

  crear: () => cab('Crear cuenta', 'Necesitas el código de la familia.', 'entrar') + `<div class="body"><form class="body" data-form="crear">
    <label>Código familiar<input id="codigo" required autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="60"></label>
    <label>Correo<input id="correo" type="email" autocomplete="username" required></label>
    <label>Contraseña<input id="clave" type="password" minlength="10" autocomplete="new-password" required><small>Mínimo 10 caracteres. No uses la de tu correo ni la del SAT.</small></label>
    <label>Repite la contraseña<input id="clave2" type="password" minlength="10" autocomplete="new-password" required></label>
    <button class="btn">Crear cuenta</button></form><p class="sm">Revisa bien tu correo: lo usarás para entrar.</p></div>`,

  inicio() {
    const p = tickets.filter(t => t.estado === 'pendiente'), u = p.filter(t => t.vence && quedan(t.vence) >= 0 && quedan(t.vence) <= 3).length;
    const l = tickets.filter(t => filtro === 'todo' || t.estado === filtro).sort((a, b) => filtro === 'pendiente' ? (a.vence || '9').localeCompare(b.vence || '9') : b.fecha.localeCompare(a.fecha));
    return cab(p.length ? `${p.length} ${p.length === 1 ? 'ticket' : 'tickets'} por facturar` : tickets.length ? 'Todo está facturado' : 'Aún no hay tickets', u ? `${u === 1 ? 'Uno está' : u + ' están'} por vencer.` : tickets.length ? 'Ninguno está por vencer.' : 'Agrega el primero con una foto.') +
      `<div class="body">${faltaPerfil() ? '<button class="note y" data-ir="perfil" style="border:0;text-align:left"><b>Completa tus datos fiscales</b><br>Los necesitas para facturar.</button>' : ''}
      <button class="btn" data-ir="agregar">Agregar ticket</button>
      ${tickets.length ? `<div class="chips">${[['pendiente', 'Por facturar'], ['facturado', 'Facturados'], ['todo', 'Todos']].map(([k, n]) => `<button data-filtro="${k}" aria-pressed="${filtro === k}">${n}</button>`).join('')}</div>
      <div>${l.map(t => `<button class="row" data-abrir="${E(t.id)}"><b>${E(t.nombre_tienda)}</b><b>${pesos(t.total)}</b><span class="sm">${corta(t.fecha)}</span><span class="r">${estado(t)}</span></button>`).join('') || '<p class="sm">No hay tickets aquí.</p>'}</div>` : ''}</div>`;
  },

  agregar: () => cab('Agregar ticket', 'Un ticket por foto, de cerca, derecho y con buena luz.') + `<div class="body">
    <label class="btn">Tomar foto<input type="file" accept="image/*" capture="environment" data-foto></label>
    <label class="btn b">Elegir de mis fotos<input type="file" accept="image/*" data-foto></label>
    <button class="btn b" data-manual>Escribir los datos a mano</button>
    <p class="note">Procura que salgan el total, la fecha y el código de barras. Si el ticket es largo, dóblalo.</p></div>`,

  leyendo: () => cab('Leyendo el ticket…', 'La primera vez tarda más porque descarga el lector.') + `<div class="body"><img class="foto" src="${borrador.url}" alt="Foto del ticket"><progress id="av" max="1"></progress><button class="btn b" data-saltar>Escribir los datos a mano</button></div>`,

  revisar() {
    const b = borrador, t = tienda(b.tienda);
    return cab(b.id ? 'Editar ticket' : 'Revisa los datos', 'Compara cada dato con tu ticket.', b.id ? 'ticket' : 'inicio') + `${b.url ? `<div class="hoja" tabindex="0"><img src="${b.url}" alt="Foto del ticket"></div>` : ''}<div class="body"><form class="body" data-form="guardar">
      <label>Tienda<select id="tienda" data-tienda>${TIENDAS.map(x => `<option value="${x.id}" ${x.id === b.tienda ? 'selected' : ''}>${x.nombre}</option>`).join('')}</select></label>
      ${b.tienda === 'otra' ? `<label>Nombre de la tienda<input id="nombre" data-b="nombre" value="${E(b.nombre)}" maxlength="80" required autocomplete="off"></label>` : ''}
      <label class="${b.dudas.includes('fecha') ? 'duda' : ''}">Fecha de compra<input id="fecha" type="date" data-b="fecha" value="${E(b.fecha)}" max="${hoy()}" required>${b.dudas.includes('fecha') ? DOS : ''}</label>
      <label class="${b.dudas.includes('total') ? 'duda' : ''}">Total<input id="total" data-b="total" inputmode="decimal" value="${E(b.total)}" required autocomplete="off">${b.dudas.includes('total') ? DOS : ''}</label>
      ${t.campos.map(c => { const v = b.campos[c.k] || '', ok = b.seguros.includes(c.k), d = b.leido && !ok && (conDuda(c, v) || b.dudas.includes(c.k) || (c.revisar && v) || (c.buscar && !v)); return `<label class="${d ? 'duda' : ''}">${c.et}${c.opcional ? ' (opcional)' : ''}${b.lectura?.vistas[c.k] && c.buscar ? `<img class="zoom" src="${b.lectura.vistas[c.k]}" alt="Código ampliado">` : ''}<input id="c-${c.k}" data-campo="${c.k}" value="${E(v)}" maxlength="200" autocomplete="off" autocapitalize="off" spellcheck="false">${d ? `<small>${!v ? 'No lo pude leer. Escríbelo como viene en el ticket. ' : conDuda(c, v) ? 'No tiene la forma esperada. ' : 'Revísalo con cuidado. '}${E(c.ayuda || '')}${b.letras[c.k]?.length ? `. Sobre todo: ${b.letras[c.k].slice(0, 6).map(([i, o]) => `letra ${i} (${E(o.join(' o '))})`).join(', ')}` : ''}</small>` : ok ? '<small>Leído del código de barras o QR.</small>' : c.ayuda ? `<small>${E(c.ayuda)}</small>` : ''}</label>`; }).join('')}
      <label>Último día para facturar<input id="vence" type="date" data-b="vence" value="${E(b.vence)}"><small>${E(t.oficial || 'Es un estimado. Si tu ticket dice otra fecha, cámbiala.')}</small></label>
      <button class="btn">Guardar ticket</button></form></div>`;
  },

  ticket() {
    const t = actual, s = tienda(t.tienda), ok = t.estado === 'facturado';
    const portal = s.enlace?.(t.campos, t.fecha) || s.portal || enlaceSeguro(t.campos.pagina) || '';
    const datos = [...s.campos.filter(c => c.k !== 'pagina').map(c => [c.et, t.campos[c.k]]), ['Fecha', aFecha(t.fecha).toLocaleDateString('es-MX')], ['Total', Number(t.total).toFixed(2)]];
    const mios = perfil ? [['RFC', perfil.rfc], ['Nombre o razón social', perfil.razon_social], ['Código postal', perfil.cp], ['Régimen fiscal', perfil.regimen && `${perfil.regimen} ${REGIMENES[perfil.regimen] || ''}`], ['Uso de CFDI', perfil.uso_cfdi && `${perfil.uso_cfdi} ${USOS[perfil.uso_cfdi] || ''}`], ['Correo', perfil.correo || yo.email]] : [];
    const fila = ([n, v]) => v ? `<div class="copy"><div><span class="sm">${E(n)}</span><b>${E(v)}</b></div><button class="btn b" data-copiar="${E(v)}">Copiar</button></div>` : '';
    return cab(t.nombre_tienda, `${pesos(t.total)}, ${corta(t.fecha)}${!ok && t.vence ? `. Factúralo a más tardar el ${corta(t.vence)}.` : ''}`, 'inicio') + `<div class="body">
      ${ok ? `<div class="note"><h2>Facturado</h2><p>${t.archivado_en ? 'La factura ya no está en la nube. Pídesela a quien administra la app: tiene la copia.' : t.xml ? 'Factura guardada.' : 'Aún no guardas el XML.'}</p></div>${['pdf', 'xml'].filter(k => t[k]).map(k => enlaces[t[k]] ? `<a class="btn ${k === 'xml' ? 'b' : ''}" href="${E(enlaces[t[k]])}" target="_blank" rel="noopener">${k === 'pdf' ? 'Ver PDF' : 'Descargar XML'}</a>` : `<button class="btn b" disabled>Preparando ${k.toUpperCase()}…</button>`).join('')}`
      : `${faltaPerfil() ? '<button class="note y" data-ir="perfil" style="border:0;text-align:left"><b>Faltan tus datos fiscales</b><br>Tócame para completarlos.</button>' : ''}
        ${portal ? `<a class="btn" href="${E(portal)}" target="_blank" rel="noopener noreferrer">Abrir portal de ${E(t.nombre_tienda)}</a>` : '<p class="note">No tengo la página de esta tienda. Búscala en el ticket.</p>'}
        <h2>Datos del ticket</h2><div>${datos.map(fila).join('')}</div><h2>Tus datos</h2><div>${mios.map(fila).join('')}</div>`}
      <h2>${ok ? 'Archivos' : 'Cuando tengas la factura'}</h2>
      <label class="btn b">${t.pdf || t.xml ? 'Cambiar PDF o XML' : 'Subir PDF y XML'}<input type="file" accept=".pdf,.xml,application/pdf,application/xml,text/xml" multiple data-factura></label>
      <button class="btn b" data-marcar="${ok ? 'pendiente' : 'facturado'}">${ok ? 'Regresar a pendientes' : 'Marcar como facturado'}</button>
      ${t.foto && enlaces[t.foto] ? `<h2>Foto</h2><img class="foto" src="${E(enlaces[t.foto])}" alt="Foto del ticket">` : ''}
      <button class="txt" data-editar>Editar datos</button><button class="txt bad" data-borrar>Eliminar ticket</button></div>`;
  },

  resumen() {
    const f = tickets.filter(t => t.estado === 'facturado'), meses = [...new Set(f.map(t => t.fecha.slice(0, 7)))].sort().reverse();
    if (mes !== 'todo' && !meses.includes(mes)) mes = 'todo';
    const l = f.filter(t => mes === 'todo' || t.fecha.startsWith(mes)), g = {};
    l.forEach(t => g[t.nombre_tienda] = (g[t.nombre_tienda] || 0) + Number(t.total));
    const o = Object.entries(g).sort((a, b) => b[1] - a[1]);
    return cab('Resumen') + `<div class="body">${f.length ? `<label>Mes de compra<select id="mes" data-mes><option value="todo">Todos</option>${meses.map(m => `<option value="${m}" ${m === mes ? 'selected' : ''}>${aFecha(m + '-01').toLocaleDateString('es-MX', { month: 'long', year: 'numeric' })}</option>`).join('')}</select></label>
      <div><p class="big">${pesos(l.reduce((a, t) => a + Number(t.total), 0))}</p><p class="sm">facturado en ${l.length} ${l.length === 1 ? 'ticket' : 'tickets'}</p></div><h2>Por tienda</h2>${o.map(([n, v]) => `<div class="bar"><p><b>${E(n)}</b>${pesos(v)}</p><span style="width:${v / o[0][1] * 100}%"></span></div>`).join('')}` : '<p>Aquí verás cuánto llevas facturado, cuando marques tu primer ticket.</p>'}</div>`;
  },

  perfil() {
    const p = perfil || {};
    return cab('Mis datos', 'Escríbelos igual que en tu Constancia de Situación Fiscal.') + `<div class="body"><form class="body" data-form="perfil">
      <label>RFC<input id="rfc" value="${E(p.rfc)}" maxlength="20" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>
      <label>Nombre o razón social<input id="razon" value="${E(p.razon_social)}" maxlength="250" autocapitalize="characters" autocomplete="off"></label>
      <label>Código postal fiscal<input id="cp" value="${E(p.cp)}" inputmode="numeric" maxlength="5" autocomplete="off"></label>
      <label>Régimen fiscal<select id="regimen"><option value="">Elige uno</option>${opciones(REGIMENES, p.regimen)}</select></label>
      <label>Uso de CFDI habitual<select id="uso">${opciones(USOS, p.uso_cfdi || 'G03')}</select></label>
      <label>Correo para facturas<input id="correof" type="email" value="${E(p.correo || yo.email)}" autocomplete="email"></label>
      <button class="btn">Guardar mis datos</button></form>
      <p class="sm">En la app solo tú ves estos datos. Quien administra la base también podría consultarlos. Nunca te pediremos la contraseña del SAT ni la e.firma.</p>
      <h2>Contraseña</h2><form class="body" data-form="clave"><label>Contraseña nueva<input id="nueva" type="password" minlength="10" required autocomplete="new-password"><small>Mínimo 10 caracteres</small></label><button class="btn b">Cambiar contraseña</button></form>
      <button class="txt" data-salir>Cerrar sesión (${E(yo.email)})</button></div>`;
  },
};
const enlaceSeguro = s => { if (!s) return ''; try { const u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };

function pintar() {
  V.innerHTML = vistas[pantalla]();
  $('#nav').hidden = !yo;
  $('#nav').innerHTML = Object.entries(NAV).map(([k, [n, i]]) => `<button data-ir="${k}" ${k === pantalla ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${i}</svg>${n}</button>`).join('');
}
function ir(p) { vuelta++; pantalla = p; pintar(); V.scrollTop = 0; V.focus({ preventScroll: true }); }

// ---------- datos ----------
async function cargar() {
  const [p, t] = await Promise.all([db.from('perfiles').select('*').maybeSingle(), db.from('tickets').select('*').order('fecha', { ascending: false }).limit(1000)]);
  if (p.error || t.error) throw p.error || t.error;
  perfil = p.data; tickets = t.data;
}
async function abrirTicket(t) {
  actual = t; ir('ticket');
  const rutas = [t.foto, t.pdf, t.xml].filter(r => r && !enlaces[r]);
  if (!rutas.length) return;
  const { data, error } = await archivos.createSignedUrls(rutas, 3000);
  if (error) return falla(error, 'No se pudieron abrir los archivos.');
  data.forEach(d => { if (d.signedUrl) enlaces[d.path] = d.signedUrl; });
  if (pantalla === 'ticket' && actual === t) { const y = V.scrollTop; pintar(); V.scrollTop = y; }
}
async function cambiar(t, c) {
  const { data, error } = await db.from('tickets').update(c).eq('id', t.id).select().single();
  if (error) throw error;
  Object.assign(t, data);
}
function nuevoBorrador(x = {}) {
  const b = { tienda: 'otra', nombre: '', fecha: '', total: '', campos: {}, dudas: [], letras: {}, seguros: [], vence: '', url: '', blob: null, leido: false, ...x };
  b.total = b.total ? Number(b.total).toFixed(2) : '';
  if (b.fecha && !b.vence) b.vence = tienda(b.tienda).vence(b.fecha);
  return b;
}
async function fotoElegida(f) {
  if (!f) return;
  let foto;
  try { foto = await prepararFoto(f); } catch (e) { return falla(e, 'No pude abrir esa foto. Prueba con otra.'); }
  borrador = nuevoBorrador({ blob: foto.blob, url: URL.createObjectURL(foto.blob) });
  ir('leyendo'); const v = vuelta;
  try {
    const lectura = await leerFoto(foto.img, p => { const a = $('#av'); if (a) a.value = p; }, zonas, basta);
    if (v !== vuelta) return;
    borrador = nuevoBorrador({ ...leerTextos(lectura), lectura, leido: true, blob: foto.blob, url: URL.createObjectURL(lectura.vista) });
    ir('revisar');
    if (borrador.voucher) return aviso('Parece un comprobante de pago. Para facturar usa el ticket de compra.');
    if (!borrador.total || !borrador.fecha) aviso('Faltó leer algún dato. Complétalo o toma otra foto más de cerca.');
  } catch (e) { if (v === vuelta) { ir('revisar'); falla(e, 'No se pudo leer. Escribe los datos a mano.'); } }
}
async function guardarTicket() {
  const b = borrador, t = tienda(b.tienda), total = Number(String(b.total).replace(/[$,\s]/g, ''));
  if (!(total > 0)) return aviso('Revisa el total.');
  const campos = Object.fromEntries(t.campos.map(c => [c.k, (b.campos[c.k] || '').trim()]).filter(([, v]) => v));
  const nombre = b.tienda === 'otra' ? b.nombre.trim() : t.nombre;
  if (!nombre) return aviso('Escribe el nombre de la tienda.');
  const clave = t.campos[0].k, igual = tickets.find(x => x.id !== b.id && x.nombre_tienda === nombre && ((campos[clave] && x.campos[clave] === campos[clave]) || (x.fecha === b.fecha && Number(x.total) === total)));
  if (igual && !await pregunta('Parece repetido', `Ya hay un ticket de ${nombre} del ${corta(igual.fecha)} por ${pesos(igual.total)}.`, 'Guardar de todos modos')) return;
  const fila = { tienda: b.tienda, nombre_tienda: nombre, fecha: b.fecha, total, vence: b.vence || null, campos };
  if (b.id) { await cambiar(actual, fila); aviso('Cambios guardados.'); return abrirTicket(actual); }
  const id = crypto.randomUUID();
  let foto = null;
  if (b.blob) {
    foto = `${yo.id}/${id}/foto.jpg`;
    const { error } = await archivos.upload(foto, b.blob, { contentType: 'image/jpeg' });
    if (error) throw error;
  }
  const { data, error } = await db.from('tickets').insert({ id, ...fila, foto }).select().single();
  if (error) { if (foto) await archivos.remove([foto]); throw error; }
  if (b.url) URL.revokeObjectURL(b.url);
  tickets.unshift(data); borrador = null; aviso('Ticket guardado.'); abrirTicket(data);
}
function leerXml(s) {
  const x = new DOMParser().parseFromString(s, 'application/xml'), q = n => x.getElementsByTagNameNS('*', n)[0];
  const c = q('Comprobante'), r = q('Receptor');
  if (!c || !r) return null;
  return { rfc: (r.getAttribute('Rfc') || '').toUpperCase(), total: Number(c.getAttribute('Total')), uuid: q('TimbreFiscalDigital')?.getAttribute('UUID') || null };
}
async function subirFactura(lista) {
  const t = actual, c = {}, dudas = [];
  for (const f of lista) {
    const tipo = /\.xml$/i.test(f.name) ? 'xml' : /\.pdf$/i.test(f.name) ? 'pdf' : '';
    if (!tipo) return aviso('Solo se aceptan archivos PDF y XML.');
    if (f.size > 5242880) return aviso('El archivo pesa más de 5 MB.');
    if (tipo === 'xml') {
      const x = leerXml(await f.text());
      if (!x) return aviso('Ese XML no parece una factura.');
      if (perfil?.rfc && x.rfc !== perfil.rfc) dudas.push(`está a nombre de otro RFC (${x.rfc})`);
      if (Math.abs(x.total - Number(t.total)) > .01) dudas.push(`su total es ${pesos(x.total)} y el del ticket es ${pesos(t.total)}`);
      c.uuid_fiscal = x.uuid;
    }
    c[tipo] = f;
  }
  if (dudas.length && !await pregunta('La factura no coincide', `Esta factura ${dudas.join(' y ')}.`, 'Guardar de todos modos')) return;
  aviso('Subiendo…');
  for (const k of ['pdf', 'xml']) if (c[k]) {
    const ruta = `${yo.id}/${t.id}/factura.${k}`;
    const { error } = await archivos.upload(ruta, c[k], { upsert: true, contentType: k === 'pdf' ? 'application/pdf' : 'application/xml' });
    if (error) throw error;
    c[k] = ruta; delete enlaces[ruta];
  }
  await cambiar(t, { ...c, estado: 'facturado', facturado_en: t.facturado_en || new Date().toISOString() });
  aviso('Factura guardada.'); abrirTicket(t);
}

// ---------- eventos ----------
document.addEventListener('click', async e => {
  const b = e.target.closest('main button, nav button'); if (!b || b.type === 'submit' && b.form) return;
  const d = b.dataset;
  try {
    if (d.ir) d.ir === 'ticket' ? abrirTicket(actual) : ir(d.ir);
    else if (d.filtro) { filtro = d.filtro; pintar(); }
    else if (d.abrir) abrirTicket(tickets.find(t => t.id === d.abrir));
    else if ('manual' in d) { borrador = nuevoBorrador({ fecha: hoy() }); ir('revisar'); }
    else if ('saltar' in d) ir('revisar');
    else if (d.copiar) { await navigator.clipboard.writeText(d.copiar); b.textContent = 'Copiado'; setTimeout(() => b.textContent = 'Copiar', 2000); }
    else if (d.marcar) {
      if (d.marcar === 'facturado' && !actual.xml && !await pregunta('¿Sin guardar la factura?', 'Puedes marcarlo ahora y subir el PDF y el XML después.', 'Marcar')) return;
      await cambiar(actual, { estado: d.marcar, facturado_en: d.marcar === 'facturado' ? new Date().toISOString() : null }); pintar();
    }
    else if ('editar' in d) { const t = actual; borrador = nuevoBorrador({ id: t.id, tienda: t.tienda, nombre: t.nombre_tienda, fecha: t.fecha, total: t.total, vence: t.vence || '', campos: { ...t.campos }, url: enlaces[t.foto] || '' }); ir('revisar'); }
    else if ('borrar' in d) {
      const t = actual;
      if (!await pregunta('¿Eliminar este ticket?', 'También se borran su foto y su factura. No se puede deshacer.', 'Eliminar')) return;
      const r = [t.foto, t.pdf, t.xml].filter(Boolean);
      if (r.length) { const { error } = await archivos.remove(r); if (error) throw error; }
      const { error } = await db.from('tickets').delete().eq('id', t.id); if (error) throw error;
      tickets = tickets.filter(x => x !== t); ir('inicio'); aviso('Ticket eliminado.');
    }
    else if ('salir' in d) await db.auth.signOut({ scope: 'local' });
  } catch (x) { falla(x, d.copiar ? 'No se pudo copiar. Mantén presionado el dato.' : 'No se pudo completar. Intenta otra vez.'); }
});
V.addEventListener('input', e => {
  const d = e.target.dataset, b = borrador;
  if (d.campo) b.campos[d.campo] = e.target.value;
  else if (d.b) { b[d.b] = e.target.value; if (d.b === 'fecha' && b.fecha) { b.vence = tienda(b.tienda).vence(b.fecha); $('#vence').value = b.vence; } }
});
V.addEventListener('change', async e => {
  const d = e.target.dataset;
  if ('foto' in d) fotoElegida(e.target.files[0]);
  else if ('factura' in d) { try { if (e.target.files.length) await subirFactura([...e.target.files]); } catch (x) { falla(x, 'No se pudo subir la factura.'); } e.target.value = ''; }
  else if ('mes' in d) { mes = e.target.value; pintar(); }
  else if ('tienda' in d) { const b = borrador; b.tienda = e.target.value; if (b.lectura) Object.assign(b, juntar(b.tienda, b.lectura)); if (b.fecha) b.vence = tienda(b.tienda).vence(b.fecha); const y = V.scrollTop; pintar(); V.scrollTop = y; $('#tienda').focus(); }
});
V.addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target.dataset.form, b = e.target.querySelector('button:not([type=button])');
  b.disabled = true;
  try {
    if (f === 'entrar') {
      const { error } = await db.auth.signInWithPassword({ email: $('#correo').value.trim(), password: $('#clave').value });
      if (error) { if (error.status === 400) aviso('El correo o la contraseña no coinciden.'); else throw error; }
    } else if (f === 'crear') {
      if ($('#clave').value !== $('#clave2').value) return aviso('Las contraseñas no son iguales.');
      const { data, error } = await db.auth.signUp({ email: $('#correo').value.trim(), password: $('#clave').value, options: { data: { codigo: $('#codigo').value } } });
      if (error) {
        if (/database error/i.test(error.message)) aviso('El código familiar no es correcto.');
        else if (error.code === 'user_already_exists' || error.code === 'email_exists') aviso('Ese correo ya tiene cuenta. Entra con tu contraseña.');
        else if (error.code === 'weak_password') aviso('Esa contraseña es muy débil. Prueba con otra más larga.');
        else if (error.status === 429) aviso('Demasiados intentos. Espera unos minutos.');
        else if (error.code === 'signup_disabled' || error.code === 'email_address_not_authorized') aviso('El registro aún no está listo. Avísale a quien administra la app.');
        else throw error;
      } else if (!data.session) aviso('La cuenta quedó sin activar. Avísale a quien administra la app.');
    } else if (f === 'guardar') await guardarTicket();
    else if (f === 'perfil') {
      const p = { id: yo.id, rfc: $('#rfc').value.toUpperCase().replace(/[^A-ZÑ&0-9]/g, ''), razon_social: $('#razon').value.trim().toUpperCase(), cp: $('#cp').value.trim(), regimen: $('#regimen').value, uso_cfdi: $('#uso').value, correo: $('#correof').value.trim(), actualizado_en: new Date().toISOString() };
      if (p.rfc && !/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(p.rfc)) return aviso('El RFC no tiene la forma correcta.');
      if (p.cp && !/^\d{5}$/.test(p.cp)) return aviso('El código postal debe tener 5 números.');
      const { data, error } = await db.from('perfiles').upsert(p).select().single();
      if (error) throw error;
      perfil = data; pintar(); aviso('Datos guardados.');
    } else if (f === 'clave') {
      const { error } = await db.auth.updateUser({ password: $('#nueva').value });
      if (error) throw error;
      $('#nueva').value = ''; aviso('Contraseña cambiada.');
    }
  } catch (x) { falla(x, 'No se pudo guardar. Intenta otra vez.'); }
  finally { b.disabled = false; }
});

setInterval(() => enlaces = {}, 45 * 60e3); // los enlaces a archivos caducan a los 50 minutos

// ---------- sesión ----------
db.auth.onAuthStateChange((_, s) => setTimeout(async () => {
  const u = s?.user || null;
  if (u?.id === yo?.id && (u || pantalla === 'crear')) return;
  if (!u && !yo) return pintar();
  yo = u; perfil = null; tickets = []; actual = borrador = null; enlaces = {};
  if (!yo) return ir('entrar');
  try { await cargar(); ir('inicio'); }
  catch (e) { V.innerHTML = cab('No se pudo cargar', 'Revisa tu internet y vuelve a abrir la app.'); falla(e, 'No se pudieron cargar tus tickets.'); }
}, 0));
