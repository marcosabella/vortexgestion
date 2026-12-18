-- Agrega el estado sin modificar cheques existentes ni sus movimientos asociados.
ALTER TYPE public.estado_cheque ADD VALUE IF NOT EXISTS 'negociado';
