# SIGSU · Frontend

Sistema Integrado de Gestión de Solicitudes Universitarias. Frontend en React + Vite que consume la API REST del backend (Spring Boot).

Sitio desplegado: [sigsu.vercel.app](https://sigsu.vercel.app)

## Requisitos

- Node 22 o superior.

## Instalación y uso

```bash
npm ci          # instala las dependencias exactas de package-lock.json
npm run dev     # servidor de desarrollo en http://localhost:5173
npm run build   # build de producción en dist/
```

## Variables de entorno

Crea un archivo `.env` en la raíz:

```bash
VITE_API_URL=http://localhost:8080
VITE_USE_MOCKS=false
```

- `VITE_API_URL`: URL base del backend.
- `VITE_USE_MOCKS`: `true` usa datos de ejemplo en memoria para desarrollo y pruebas; en producción va en `false`.

## Pruebas

```bash
npm run lint    # ESLint
npm run test    # Vitest
```

El CI de GitHub Actions ejecuta `npm ci`, lint, pruebas y build en cada push y pull request.

## Roles

- **Solicitante:** registra solicitudes, sigue su estado y califica el servicio.
- **Técnico:** atiende las solicitudes asignadas y registra la solución.
- **Supervisor:** clasifica, asigna técnicos, revisa y cierra solicitudes.
- **Administrador:** gestiona usuarios y catálogos.

## Despliegue

Se publica en Vercel. `vercel.json` redirige todas las rutas a `index.html` para que funcione el enrutado del lado del cliente. Configura `VITE_API_URL` y `VITE_USE_MOCKS` en los entornos Production y Preview del proyecto en Vercel.
