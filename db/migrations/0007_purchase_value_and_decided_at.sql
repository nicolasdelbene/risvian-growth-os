-- 0007 · spec 021. Requiere 0001 y 0006. Lista para aplicar; la spec no la aplica a ninguna base.
-- Aplicarla ANTES de desplegar el código de la spec 021: la sincronización escribe purchase_value y
-- aprobar o rechazar escribe decided_at.
--
-- ad_days.purchase_value: valor de las compras atribuidas por Meta (action_values de tipo purchase), en la
-- moneda de la fila. null = no medido (filas anteriores a esta migración): el panel no lo trata como 0.
-- recommendations.decided_at: cuándo una persona la aprobó o rechazó. El paso de agentes no vuelve a
-- proponer la misma (regla, sujeto) durante 14 días desde ahí. null en las decididas antes de esta migración:
-- para esas cuenta created_at.

alter table ad_days add column purchase_value numeric check (purchase_value is null or purchase_value >= 0);

alter table recommendations add column decided_at timestamptz;
