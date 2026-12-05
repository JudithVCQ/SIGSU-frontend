# Contratos propuestos por el frontend

Cambios de API que el frontend necesita y que el contrato vigente (`/v3/api-docs`) aún no cubre. Mientras no existan, el frontend oculta la función correspondiente en modo API real.

Ya cubierto por el contrato y retirado de esta lista: el 409 de duplicado al registrar (`SolicitudDuplicadaErrorResponse`), el código de prioridad (se toma de `CatalogoResponse.codigo` en `/api/prioridades`), el límite de resolución (`limiteRevision` y `limiteResolucion` en `SolicitudResponse`, calculados por el backend) y la decisión de reaperturas (`reaperturaId` en `SolicitudResponse` y el filtro `GET /api/solicitudes?reaperturaPendiente=true`).

## Motivo al solicitar una reapertura (RN-016)

`POST /api/solicitudes/{solicitudId}/reaperturas` no tiene cuerpo, así que el solicitante no puede explicar por qué pide reabrir el caso, y `ReaperturaResponse` no tiene dónde mostrarlo al supervisor.

Propuesta:

```json
// ReaperturaRequest (POST /api/solicitudes/{solicitudId}/reaperturas)
{ "motivo": "El proyector volvió a fallar al día siguiente." }
```

- `motivo`: string. Que sea obligatorio o no lo decide negocio; el ERS no lo precisa.
- Agregar `motivo` a `ReaperturaResponse` (hoy solo tiene `motivoDecision`, que es el del supervisor).
