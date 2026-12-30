-- La marca el programa de copias cuando borra de la nube una factura que ya está en la PC.
alter table public.tickets add column archivado_en timestamptz;
