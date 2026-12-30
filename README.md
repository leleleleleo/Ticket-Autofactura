# Ticket Autofactura

App web familiar para guardar tickets de compra y facturarlos. Cada quien entra con su cuenta y solo ve lo suyo.

## Qué hace esta versión
- Lee la foto del ticket en el mismo celular (tienda, fecha, total y códigos) y marca los datos dudosos.
- Avisa cuánto falta para que venza cada ticket.
- Abre el portal de la tienda y da cada dato listo para copiar.
- Guarda el PDF y el XML, y avisa si el RFC o el total no coinciden.

Todavía **no** factura sola: eso lo hará el bot, que aún no existe. Tampoco borra archivos ni los copia a la PC.

## Archivos
| Archivo | Para qué |
|---|---|
| `tiendas.js` | Tiendas, datos que pide cada portal y plazos. Aquí se agregan más |
| `lectura.js` | Prepara y lee la foto |
| `app.js`, `estilos.css`, `index.html` | La app |
| `config.js` | Dirección y clave pública de Supabase |
| `supabase/*.sql` | Tablas, permisos y código familiar (ya aplicados) |
| `vendor/` | Librerías: supabase-js 2.121.0 (MIT), tesseract.js 6.0.1 (Apache 2.0), zxing-wasm 3.1.9 (MIT), Archivo (OFL) |

## Cuidado
- Este repositorio es público. Nunca subas tickets, facturas, RFC ni la clave `secret` o `service_role`.
- Para crear una cuenta hace falta el código familiar. Se cambia en el SQL Editor de Supabase: `select privado.cambiar_codigo('EL-CODIGO-NUEVO');`
- El botón "Add user" de Supabase no funciona, porque no pide el código.
- Los plazos son estimados, salvo cuando el ticket los dice.
