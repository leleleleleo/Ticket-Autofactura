"""Bot de facturas, primera etapa: Farmacias Guadalajara.

Abre el portal, llena los datos del ticket y los fiscales, y SE DETIENE.
No toca "Obtener Factura": ese clic lo da la persona, después de revisar.

  python bot.py
"""
import sys
from urllib.parse import urlencode
from comun import Nube, ajustes

PORTAL = 'https://www.movil.farmaciasguadalajara.com/facturacion/'
FISCALES = {'rfc': 'RFC', 'razon_social': 'Nombre / Razón Social', 'cp': 'Código Postal', 'regimen': 'Régimen Fiscal', 'uso_cfdi': 'Uso de CFDI'}


class Alto(Exception):
    """Algo no salió como se esperaba. El bot se detiene y lo explica."""


def revisar(t, p):
    if t['tienda'] != 'farmacia-guadalajara':
        raise Alto('Por ahora solo sé llenar Farmacias Guadalajara.')
    if t['estado'] != 'pendiente':
        raise Alto('Ese ticket ya está facturado.')
    if f := [n for k, n in {'folio': 'folio', 'caja': 'caja', 'ticket': 'No. Ticket'}.items() if not t['campos'].get(k)]:
        raise Alto('Al ticket le falta: ' + ', '.join(f))
    if f := [n for k, n in FISCALES.items() if not (p or {}).get(k)]:
        raise Alto('En "Mis datos" falta: ' + ', '.join(f))


def llenar(pag, t, p, portal=PORTAL):
    """Deja el formulario listo para revisar. No emite la factura."""
    c = t['campos']
    pag.goto(portal + '?' + urlencode({'folio': c['folio'], 'caja': c['caja'], 'ticket': c['ticket'], 'fecha': t['fecha'], **({'tienda': c['sucursal']} if c.get('sucursal') else {})}))
    pag.get_by_label('Folio factura').wait_for(timeout=30000)
    for et, v in {'Folio factura': c['folio'], 'Caja': c['caja'], 'Fecha de compra': t['fecha'], 'No. Ticket': c['ticket']}.items():
        x = pag.get_by_label(et, exact=True)
        if x.input_value().strip() != v:
            x.fill(v)
    pag.get_by_role('button', name='Validar Folio').click()
    rfc = pag.get_by_label('RFC', exact=True)
    for _ in range(40):
        if rfc.is_visible() and rfc.is_enabled():
            break
        pag.wait_for_timeout(500)
    else:
        raise Alto('El portal no aceptó el folio, o pide algo más. Míralo en la ventana.')
    for k, et in FISCALES.items():
        x = pag.get_by_label(et, exact=True)
        x.select_option(p[k]) if k in ('regimen', 'uso_cfdi') else x.fill(p[k])
        if x.input_value() != p[k]:
            raise Alto(f'No pude llenar "{et}".')


def elegir(l):
    for n, t in enumerate(l, 1):
        print(f'  {n}. {t["fecha"]}  ${float(t["total"]):,.2f}  folio {t["campos"].get("folio", "sin folio")}  ({t["correo"]})')
    s = input('¿Cuál lleno? Escribe el número: ').strip()
    if not s.isdigit() or not 1 <= int(s) <= len(l):
        raise Alto('No elegiste ninguno.')
    return l[int(s) - 1]


def main():
    from playwright.sync_api import sync_playwright
    nube = Nube(ajustes()['CLAVE_SECRETA'])
    correos = nube.correos()
    l = [{**t, 'correo': correos.get(t['user_id'], '')} for t in nube.filas('tickets', '&estado=eq.pendiente&tienda=eq.farmacia-guadalajara')]
    if not l:
        raise Alto('No hay tickets de Farmacias Guadalajara por facturar.')
    t = elegir(l)
    p = next((x for x in nube.filas('perfiles') if x['id'] == t['user_id']), None)
    revisar(t, p)
    with sync_playwright() as pw:
        nav = pw.chromium.launch(headless=False)
        pag = nav.new_page()
        try:
            llenar(pag, t, p)
            print('\nListo para revisar. Si todo está bien, TÚ tocas "Obtener Factura".\nDespués descarga el PDF y el XML y súbelos en la app.')
        except Exception as e:
            print(f'\nMe detuve: {e if isinstance(e, Alto) else "la página no respondió como esperaba."}')
        input('\nCuando termines, presiona Enter aquí para cerrar el navegador. ')
        nav.close()


if __name__ == '__main__':
    try:
        main()
    except Alto as e:
        sys.exit(str(e))
