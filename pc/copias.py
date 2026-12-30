"""Copia tickets y facturas a esta PC, en una carpeta por persona.

  python copias.py            copia cada 15 minutos hasta que cierres la ventana
  python copias.py --una-vez  copia una vez y termina

Limpiar la nube está APAGADO hasta que pongas LIMPIAR_NUBE=si en ajustes.txt.
Nunca se borra algo que no esté copiado y verificado en esta PC.
"""
import hashlib, json, re, sys, time, urllib.error
from datetime import datetime, timedelta, timezone
from pathlib import Path
from comun import AQUI, Nube, ajustes

DIAS_FOTO, DIAS_FACTURA = 30, 365
NOMBRES = {'foto': 'foto.jpg', 'pdf': 'factura.pdf', 'xml': 'factura.xml'}


def limpio(s):
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]', '', str(s)).strip(' .')[:60].strip(' .')
    return '_' + s if re.fullmatch(r'(?i)(con|prn|aux|nul|com\d|lpt\d)(\..*)?', s) or not s else s


huella = lambda b: hashlib.sha256(b).hexdigest()


class Registro:
    """Recuerda qué se copió, para no bajarlo otra vez."""
    def __init__(self, ruta):
        self.ruta = ruta
        self.d = json.loads(ruta.read_text(encoding='utf-8')) if ruta.exists() else {}

    def guardar(self):
        t = self.ruta.with_suffix('.tmp')
        t.write_text(json.dumps(self.d, ensure_ascii=False, indent=1), encoding='utf-8')
        t.replace(self.ruta)


def intacta(reg, raiz, ruta):
    """La copia local existe y es idéntica a la que se bajó."""
    r = reg.d.get(ruta)
    p = raiz / r['local'] if r else None
    return bool(p and p.is_file() and huella(p.read_bytes()) == r['sha'])


def copiar(nube, reg, raiz, carpeta, tipo, ruta):
    f = nube.ficha(ruta)
    if not f:
        return False
    r = reg.d.get(ruta)
    if r and r['version'] == f['version'] and intacta(reg, raiz, ruta):
        return False
    b = nube.bajar(ruta)
    if len(b) != f['tam']:
        raise RuntimeError('se bajó incompleto')
    destino = raiz / carpeta / NOMBRES[tipo]
    destino.parent.mkdir(parents=True, exist_ok=True)
    if destino.exists() and huella(destino.read_bytes()) != huella(b):
        n = 1  # cambió la factura: la anterior se conserva
        while (viejo := destino.with_name(f'{destino.stem} (anterior {n}){destino.suffix}')).exists():
            n += 1
        destino.replace(viejo)
    t = destino.with_suffix('.parcial')
    t.write_bytes(b)
    t.replace(destino)
    reg.d[ruta] = {'local': str(Path(carpeta) / NOMBRES[tipo]), 'version': f['version'], 'sha': huella(b)}
    reg.guardar()
    return True


def limpiar(nube, reg, raiz, t, ahora):
    """Quita de la nube lo viejo que ya está a salvo. Regresa cuántos archivos quitó."""
    if t['estado'] != 'facturado' or not t['facturado_en']:
        return 0
    dias = (ahora - datetime.fromisoformat(t['facturado_en'].replace('Z', '+00:00'))) / timedelta(days=1)
    tipos = (['foto'] if dias >= DIAS_FOTO else []) + (['pdf', 'xml'] if dias >= DIAS_FACTURA else [])
    tipos = [k for k in tipos if t[k]]
    if not tipos:
        return 0
    for k in tipos:  # la versión de la nube debe ser justo la que está copiada
        f = nube.ficha(t[k])
        if f and not (intacta(reg, raiz, t[k]) and reg.d[t[k]]['version'] == f['version']):
            return 0
    cambio = {k: None for k in tipos}
    if 'xml' in tipos or 'pdf' in tipos:
        cambio['archivado_en'] = ahora.isoformat()
    nube.borrar([t[k] for k in tipos])
    nube.cambiar(t['id'], cambio)
    return len(tipos)


def vuelta(nube, reg, raiz, borrar):
    correos, nuevos, quitados, fallas = nube.correos(), 0, 0, 0
    for t in nube.filas('tickets'):
        carpeta = str(Path(limpio(correos.get(t['user_id'], t['user_id']))) / t['fecha'][:7] /
                      f"{t['fecha']} {limpio(t['nombre_tienda'])} {float(t['total']):.2f} {t['id'][:6]}")
        # Si el ticket ya tenía carpeta, se queda en la misma aunque cambien sus datos
        for k in NOMBRES:
            if t[k] and t[k] in reg.d:
                carpeta = str(Path(reg.d[t[k]]['local']).parent)
                break
        for k in NOMBRES:
            if t[k]:
                try:
                    nuevos += copiar(nube, reg, raiz, carpeta, k, t[k])
                except Exception as e:
                    fallas += 1
                    print(f'  No se pudo copiar {NOMBRES[k]} de {t["nombre_tienda"]} ({t["fecha"]}): {e}')
        if borrar:
            try:
                quitados += limpiar(nube, reg, raiz, t, datetime.now(timezone.utc))
            except Exception as e:
                fallas += 1
                print(f'  No se pudo limpiar {t["nombre_tienda"]} ({t["fecha"]}): {e}')
    print(f'{datetime.now():%d/%m %H:%M}  Copiados: {nuevos}. Quitados de la nube: {quitados}. Fallas: {fallas}.')
    return nuevos, quitados, fallas


def main():
    a = ajustes()
    raiz = Path(a.get('CARPETA') or Path.home() / 'Documents' / 'Facturas')
    raiz.mkdir(parents=True, exist_ok=True)
    borrar = a.get('LIMPIAR_NUBE', 'no').lower() in ('si', 'sí')
    nube, reg = Nube(a['CLAVE_SECRETA']), Registro(raiz / 'registro.json')
    print(f'Copiando a {raiz}. Limpiar la nube: {"encendido" if borrar else "apagado"}.')
    while True:
        try:
            r = vuelta(nube, reg, raiz, borrar)
        except urllib.error.HTTPError as e:
            r = (0, 0, 1)
            print('La clave secreta no es correcta.' if e.code in (401, 403) else f'Supabase respondió con error {e.code}.')
        except OSError as e:
            r = (0, 0, 1)
            print(f'Sin conexión: {e}')
        if '--una-vez' in sys.argv:
            sys.exit(1 if r[2] else 0)
        time.sleep(15 * 60)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('Listo, detenido.')
