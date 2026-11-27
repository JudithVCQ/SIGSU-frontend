# Contratos propuestos por el frontend

Cambios de API que el frontend espera del backend. Mientras no existan, el frontend funciona sin ellos.

## Duplicado al registrar (RF-052, RN-021)

`POST /api/solicitudes`: si el mismo solicitante ya tiene un caso activo (REGISTRADA, EN_EVALUACION, ASIGNADA o EN_ATENCION) con el mismo título y la misma ubicación (comparados por separado, sin mayúsculas, tildes ni signos y con espacios normalizados), responder **409 Conflict** sin crear la solicitud:

```json
{
  "message": "Ya tienes una solicitud activa con el mismo título y ubicación.",
  "solicitudOriginalCodigo": "SOL-2026-000009"
}
```

El frontend ya hace esta comprobación antes de enviar; el 409 cubre los casos que no detecte (por ejemplo, dos envíos casi simultáneos).

## Código de prioridad en `SolicitudResponse` (RN-011, RN-012)

Campo opcional `prioridadCodigo` (`ALTA`, `MEDIA`, `BAJA`…). Si falta, el frontend usa `prioridadNombre` normalizado para aplicar la política de plazos.
