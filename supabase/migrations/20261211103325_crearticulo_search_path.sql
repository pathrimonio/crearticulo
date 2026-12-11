-- Crearticulo: fija el search_path de las dos funciones de disparador.
-- El asesor de seguridad de Supabase las marcó como "Function Search Path Mutable".
-- No cambia su comportamiento: solo usan new, old, now() y pg_trigger_depth().
alter function crearticulo.impedir_cambios() set search_path = '';
alter function crearticulo.tocar_updated_at() set search_path = '';
