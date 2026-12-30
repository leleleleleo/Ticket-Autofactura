"""Conexión con Supabase para los programas que corren en la PC."""
import json, os, sys, urllib.error, urllib.parse, urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
URL = 'https://mrjqmghvvqfgwegbjjqh.supabase.co'


def ajustes():
    """Lee ajustes.txt. Ese archivo nunca se sube a GitHub."""
    ruta = AQUI / 'ajustes.txt'
    if not ruta.exists():
        sys.exit('Falta ajustes.txt. Copia ajustes.ejemplo.txt, cámbiale el nombre y llénalo.')
    a = {}
    for l in ruta.read_text(encoding='utf-8-sig').splitlines():
        if '=' in l and not l.lstrip().startswith('#'):
            k, v = l.split('=', 1)
            a[k.strip().upper()] = v.strip().strip('"')
    if not a.get('CLAVE_SECRETA') or 'PEGA' in a['CLAVE_SECRETA']:
        sys.exit('Falta la CLAVE_SECRETA en ajustes.txt.')
    if a['CLAVE_SECRETA'].startswith('sb_publishable'):
        sys.exit('Esa es la clave pública. Se necesita la secreta (empieza con sb_secret_).')
    return a


class Nube:
    def __init__(self, clave, url=None):
        self.url, self.clave = (url or os.environ.get('SUPABASE_PRUEBA') or URL).rstrip('/'), clave

    def pedir(self, metodo, ruta, datos=None, crudo=False, **cab):
        h = {'apikey': self.clave, **cab}
        if self.clave.startswith('eyJ'):
            h['Authorization'] = 'Bearer ' + self.clave
        cuerpo = None
        if datos is not None:
            cuerpo, h['Content-Type'] = json.dumps(datos).encode(), 'application/json'
        r = urllib.request.Request(self.url + ruta, cuerpo, h, method=metodo)
        with urllib.request.urlopen(r, timeout=60) as x:
            b = x.read()
        return b if crudo else (json.loads(b) if b else None)

    def filas(self, tabla, filtro=''):
        todo, n = [], 0
        while True:
            p = self.pedir('GET', f'/rest/v1/{tabla}?select=*{filtro}&order={"id"}&limit=500&offset={n}')
            todo += p
            if len(p) < 500:
                return todo
            n += 500

    def cambiar(self, ticket, datos):
        r = self.pedir('PATCH', f'/rest/v1/tickets?id=eq.{ticket}', datos, Prefer='return=representation')
        if len(r) != 1:
            raise RuntimeError('No se pudo actualizar el ticket')

    def correos(self):
        d, n = {}, 1
        while True:
            u = self.pedir('GET', f'/auth/v1/admin/users?page={n}&per_page=200')['users']
            d.update({x['id']: x.get('email') or x['id'] for x in u})
            if len(u) < 200:
                return d
            n += 1

    def ficha(self, ruta):
        """Tamaño y versión de un archivo, o None si no existe."""
        carpeta, nombre = ruta.rsplit('/', 1)
        for x in self.pedir('POST', '/storage/v1/object/list/archivos', {'prefix': carpeta, 'limit': 100, 'offset': 0}):
            if x['name'] == nombre and x.get('metadata'):
                return {'tam': x['metadata']['size'], 'version': x['metadata'].get('eTag') or x.get('updated_at')}
        return None

    def bajar(self, ruta):
        return self.pedir('GET', '/storage/v1/object/authenticated/archivos/' + urllib.parse.quote(ruta), crudo=True)

    def borrar(self, rutas):
        self.pedir('DELETE', '/storage/v1/object/archivos', {'prefixes': rutas})
