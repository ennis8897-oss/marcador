# MARCADOR LIVE

Panel único para controlar el partido y una URL independiente, limpia y transparente para OBS.

## URLs
- `/` — panel del streamer: equipos, escudos/iniciales, colores, reloj, período, goles, tarjetas, cambios e historial.
- `/marcador` — solo el gráfico del marcador para OBS, sin controles ni panel.
- `/moderadores` — acceso privado para moderadores. Pueden registrar eventos y deshacer el último, pero no cambiar la identidad ni la configuración del partido.

## Requisitos
- Cuenta de Supabase.
- Cuenta de Netlify.
- Node.js 18 o superior (solo para probar localmente).

## Paso 1 — Crear la base de datos
1. Entrá en https://supabase.com y creá un proyecto.
2. Abrí **SQL Editor** → **New query**.
3. Copiá todo el contenido de `database.sql`, pegalo y tocá **Run**.
4. En **Project Settings → API**, copiá `Project URL` y la clave `service_role` (secreta; nunca la publiques).

## Paso 2 — Preparar la contraseña del streamer
La contraseña del streamer se configura como hash bcrypt en Netlify. Desde una terminal, dentro de la carpeta del proyecto, ejecutá:
```bash
npm install
node -e "const b=require('bcryptjs'); b.hash(process.argv[1],12).then(console.log)" "TU_CLAVE_PRIVADA"
```
Copiá el resultado completo. No compartas esta clave ni el hash.

## Paso 3 — Subir a GitHub
1. Descomprimí el ZIP.
2. Creá un repositorio privado en GitHub.
3. Subí todos los archivos y carpetas del proyecto a la raíz del repositorio.

## Paso 4 — Publicar en Netlify
1. Entrá en https://app.netlify.com → **Add new site** → **Import an existing project**.
2. Conectá GitHub y elegí el repositorio.
3. En configuración de build, dejá el comando vacío o `npm install`; directorio de publicación: `public`.
4. Publicá el sitio.

## Paso 5 — Variables privadas de Netlify
En Netlify: **Site configuration → Environment variables → Add a variable**. Agregá:
- `SUPABASE_URL` = Project URL de Supabase.
- `SUPABASE_SERVICE_ROLE_KEY` = clave `service_role` de Supabase.
- `JWT_SECRET` = una cadena aleatoria larga y privada (mínimo 32 caracteres).
- `ADMIN_PASSWORD_HASH` = hash bcrypt creado en el paso 2.

Guardá y hacé **Deploys → Trigger deploy → Clear cache and deploy site**.

## Paso 6 — Configurar el partido
1. Abrí `https://TU-SITIO.netlify.app/`.
2. Ingresá la contraseña del streamer.
3. Completá los nombres, iniciales/escudos (texto corto) y colores de los equipos.
4. Iniciá el reloj y elegí el período.
5. Usá los botones para cargar goles, tarjetas y cambios.

## Paso 7 — Conectar OBS
1. En el panel, tocá **Copiar URL**.
2. En OBS, en **Fuentes**, tocá **+ → Navegador**.
3. Pegá la dirección `https://TU-SITIO.netlify.app/marcador`.
4. Configurá un ancho aproximado de 900 y alto de 180 (ajustalo a tu escena).
5. Activá fondo transparente si OBS muestra esa opción. La página ya está diseñada con fondo transparente fuera del gráfico.

## Paso 8 — Dar acceso a moderadores
1. Desde el panel, creá un código numérico de 6 a 12 dígitos y guardalo.
2. Compartí el enlace `https://TU-SITIO.netlify.app/moderadores` y el código por privado.
3. El moderador ingresa el código y puede cargar eventos. No puede modificar equipos, colores, reloj ni claves.

## Notas
- La sincronización se realiza consultando el estado del partido cada 1–2 segundos; no requiere recargar OBS.
- El marcador OBS no expone botones ni credenciales.
- El proyecto es una base funcional que requiere configurar Supabase y Netlify. No se puede verificar una conexión real hasta que se despliegue con tus propias credenciales.
- Para cambiar la contraseña principal del streamer, generá un hash nuevo y reemplazá `ADMIN_PASSWORD_HASH` en Netlify; luego redeployá.
