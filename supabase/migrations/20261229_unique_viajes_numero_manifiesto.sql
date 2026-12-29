-- Garantiza que numero_manifiesto en public.viajes no esté vacío y sea único (insensible a mayúsculas/espacios)

UPDATE public.viajes
SET numero_manifiesto = btrim(numero_manifiesto)
WHERE numero_manifiesto <> btrim(numero_manifiesto);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'viajes_numero_manifiesto_not_blank_check'
      AND conrelid = 'public.viajes'::regclass
  ) THEN
    ALTER TABLE public.viajes
      ADD CONSTRAINT viajes_numero_manifiesto_not_blank_check
      CHECK (btrim(numero_manifiesto) <> '');
  END IF;
END
$$;

CREATE UNIQUE INDEX IF NOT EXISTS viajes_numero_manifiesto_unique_idx
  ON public.viajes (lower(btrim(numero_manifiesto)));
