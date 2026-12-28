# Control de Fletes

Aplicación web para la gestión operativa y financiera de flotas de transporte de carga. Permite administrar camiones, registrar viajes con cálculo automático de utilidad, controlar mantenimientos y generar reportes exportables.

## Funcionalidades principales

- **Control de flota**: Registro, edición y estado operativo de camiones.
- **Gestión de viajes**: Seguimiento de fletes con cálculo automático de utilidad neta (`flete - gastos`) y exportación de listados.
- **Mantenimientos**: Control de mantenimientos programados (preventivos y correctivos) por unidad.
- **Reportes**: Resumen financiero mensual o por rango de fechas, agrupado por camión.
- **Exportación**: Generación de archivos Excel (`.xlsx`) y PDF desde viajes y reportes.
- **Administración de usuarios**: Alta y baja de cuentas con control de acceso basado en roles.

## Stack tecnológico

- **Frontend**: Vue 3, Vite, Vue Router, Pinia
- **Estilos**: Tailwind CSS (modo claro/oscuro y diseño responsive), Lucide Vue Next
- **Backend / BaaS**: Supabase (PostgreSQL, Auth, Row Level Security y Edge Functions)
- **Exportación**: SheetJS (`xlsx`), jsPDF (`jspdf` y `jspdf-autotable`)
- **Despliegue**: Netlify

## Roles y permisos

El acceso a la aplicación se controla mediante el campo `rol` en `public.profiles`, protegido por guardias de ruta en el cliente y políticas RLS en PostgreSQL.

| Funcionalidad | Administrador (`administrador`) | Lector (`lector`) |
| --- | --- | --- |
| Camiones (consultar) | Sí | Sí |
| Camiones (crear, editar, eliminar) | Sí | No |
| Viajes (consultar y exportar) | Sí | Sí |
| Viajes (crear, editar, eliminar) | Sí | No |
| Mantenimientos (consultar) | Sí | Sí |
| Mantenimientos (crear, editar, eliminar) | Sí | No |
| Reportes (consultar y exportar Excel/PDF) | Sí | Sí |
| Gestión de usuarios (`/usuarios`) | Sí | No |
| Editar perfil propio y cambiar contraseña | Sí | Sí |

### Contraseña temporal y cambio obligatorio

Los usuarios creados desde el módulo de administración mediante la Edge Function `create-user` reciben la contraseña temporal `123456` y el metadato `must_change_password: true` en Supabase Auth. Al iniciar sesión, la aplicación muestra una alerta persistente indicando el cambio obligatorio de contraseña; el flujo valida la contraseña actual, exige una nueva clave de al menos 6 caracteres distinta de `123456` y desactiva la bandera al completarse.

## Estructura del proyecto

```text
control-fletes/
├── public/                     # Archivos estáticos
├── src/
│   ├── components/             # Componentes reutilizables y modales por módulo
│   │   ├── auth/               # Cambio de contraseña y edición de perfil
│   │   ├── camiones/           # Modales CRUD de camiones
│   │   ├── common/             # Componentes compartidos
│   │   ├── layout/             # Layout principal, sidebar y topbar
│   │   ├── mantenimientos/     # Modales CRUD de mantenimientos
│   │   ├── usuarios/           # Creación y eliminación de usuarios
│   │   └── viajes/             # Modales CRUD de viajes
│   ├── composables/            # Lógica reactiva reutilizable (ej. useTheme.js)
│   ├── router/                 # Definición de rutas y guardias de autenticación/rol
│   ├── services/               # Cliente de Supabase (supabase.js)
│   ├── stores/                 # Estado global con Pinia (auth.js, ui.js)
│   ├── utils/                  # Formateadores y utilidades de exportación Excel/PDF
│   └── views/                  # Vistas principales (Login, Camiones, Viajes, Mantenimientos, Reportes, Usuarios)
├── supabase/
│   └── functions/              # Edge Functions (create-user, delete-user, update-profile)
├── tests/                      # Pruebas unitarias con Vitest
├── .env.example                # Plantilla de variables de entorno
├── netlify.toml                # Configuración de build y redirecciones SPA en Netlify
└── package.json
```

## Instalación y configuración local

Requisitos previos: Node.js 18+ y npm.

1. Clonar el repositorio e ingresar al directorio:

```bash
git clone https://github.com/victormanuelvalencia/control-fletes.git
cd control-fletes
```

2. Instalar dependencias:

```bash
npm install
```

3. Crear el archivo `.env` a partir de `.env.example` y completar las credenciales de Supabase:

```bash
cp .env.example .env
```

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-anon-publica
```

4. Levantar el servidor de desarrollo:

```bash
npm run dev
```

Scripts adicionales disponibles:

- `npm run build`: Genera el bundle de producción en `dist/`.
- `npm run preview`: Previsualiza el build de producción en local.
- `npm test`: Ejecuta la suite de pruebas con Vitest.

## Configuración de Supabase

1. **Esquema SQL y políticas RLS**:
   En el SQL Editor de tu proyecto en Supabase, crea las tablas `public.profiles`, `public.camiones`, `public.viajes` y `public.mantenimientos` junto con sus políticas de Row Level Security (lectura para usuarios autenticados y escritura restringida a usuarios con `rol = 'administrador'`).

2. **Primer usuario administrador**:
   - Crea el usuario inicial desde **Authentication > Users** en el panel de Supabase.
   - Inserta o actualiza su registro correspondiente en `public.profiles` usando el mismo `id` (UUID) con `rol = 'administrador'`:

   ```sql
   INSERT INTO public.profiles (id, email, nombre, rol)
   VALUES ('<UUID_DEL_USUARIO>', 'admin@ejemplo.com', 'Administrador', 'administrador')
   ON CONFLICT (id) DO UPDATE SET rol = 'administrador';
   ```

3. **Despliegue de Edge Functions**:
   Con [Supabase CLI](https://supabase.com/docs/guides/cli) autenticado y enlazado al proyecto (`supabase link --project-ref <PROJECT_REF>`), despliega la función `create-user` (y las funciones auxiliares `delete-user` y `update-profile`):

   ```bash
   supabase functions deploy create-user
   supabase functions deploy delete-user
   supabase functions deploy update-profile
   ```

   Las funciones validan el JWT del solicitante y utilizan `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` (inyectadas automáticamente por Supabase). Si utilizas un dominio personalizado distinto de `localhost` o `*.netlify.app`, configúralo en el secreto `ALLOWED_ORIGINS`.

## Despliegue en Netlify

1. Conecta el repositorio en Netlify.
2. Configura las siguientes variables de entorno en **Site configuration > Environment variables**:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. El archivo `netlify.toml` incluido en la raíz ya define el comando de compilación (`npm run build`), el directorio de publicación (`dist`) y la regla de redirección (`/* -> /index.html` con código `200`) necesaria para el enrutamiento SPA de Vue Router en modo `history`.
