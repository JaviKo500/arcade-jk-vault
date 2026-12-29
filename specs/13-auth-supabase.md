# SPEC 13 — Registro, login y autenticación con Supabase Auth

> **Estado:** Approved · **Depende de:** SPEC 01 (`01-mvp-visual-screens.md` — pantalla `/auth`, `Nav`, `SessionProvider`), SPEC 04 (`04-supabase-infrastructure.md` — clientes de Supabase, `proxy.ts` pendiente), SPEC 06 (`06-games-and-leaderboard-supabase.md` — formato de `player_name`, "TU MEJOR MARCA") · **Fecha:** 2026-12-28
> **Objetivo:** Sustituir la sesión simulada de `localStorage` por cuentas reales de Supabase Auth (email y contraseña, Google y GitHub) con un nombre de jugador único, manteniendo el modo invitado.

## Scope

**Incluye:**

- **Tabla `profiles`** en una migración nueva: un nombre de jugador único por cuenta, de 3 a 12 caracteres (`A-Z`, `0-9`, `_`), sin cambios posteriores y con `INVITADO` reservado. Con RLS.
- **Pantalla `/auth`** conectada a Supabase Auth, con sus dos pestañas:
  - "Iniciar sesión": email y contraseña.
  - "Crear cuenta": nombre de jugador, email y contraseña (mínimo 8 caracteres).
  - Botón para mostrar la contraseña, estados de carga y errores en español.
  - Aviso "Revisa tu correo" si la confirmación de email está activada.
- **Acceso con Google y GitHub** desde los botones actuales de `/auth`.
- **Pantalla `/auth/player-name`** ("ELIGE TU NOMBRE"): obligatoria para completar una cuenta creada con Google o GitHub. Si el usuario la abandona, navega y juega como invitado, y el `Nav` muestra un botón "ELIGE TU NOMBRE".
- **Recuperación de contraseña:** `/auth/forgot-password` pide el email y `/auth/reset-password` guarda la contraseña nueva.
- **Ruta `/auth/callback`:** recibe el retorno de Google, GitHub y los enlaces de los correos.
- **`proxy.ts`:** refresca la sesión y redirige a `/` a quien visite `/auth` con la sesión iniciada.
- **Vuelta al origen:** tras entrar, el usuario regresa a la página desde la que pulsó "Iniciar Sesión". Solo se aceptan rutas internas.
- **Sesión real en `SessionProvider`:** sustituye a `lib/session.ts` y borra la clave `arcade-vault:session`.
- **Menú de cuenta en el `Nav`:** desplegable con "Cerrar sesión" en escritorio y la misma opción en el panel móvil.
- **Modo invitado** sin cambios: puede jugar a todo y guardar puntuaciones.
- **Guía de configuración** de Supabase Auth, Google, GitHub y el SMTP de Resend para `http://localhost:3000`.

**Fuera de alcance (para specs futuras):**

- Vincular puntuaciones a cuentas (`user_id` en `scores`) e impedir que un invitado use el nombre de un usuario registrado.
- Activar la confirmación de email y enviar correos a cualquier usuario: requiere un dominio verificado en Resend.
- Configurar producción: URLs de retorno y dominio.
- Pantalla de perfil, avatar y cambio de nombre de jugador.
- Cambiar el email y borrar la cuenta.
- Otros proveedores, enlaces mágicos y verificación en dos pasos.

## Modelo de datos

### Migración `supabase/migrations/<timestamp>_profiles.sql`

```sql
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  player_name text not null unique
              check (player_name ~ '^[A-Z0-9_]{3,12}$' and player_name <> 'INVITADO'),
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "own profile is readable" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);
create policy "own profile can be created" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);

revoke all on public.profiles from anon, authenticated;
grant select, insert on public.profiles to authenticated;
-- Sin permisos ni políticas de update/delete: el nombre no se puede cambiar.
```

La misma migración crea dos funciones, ambas `security definer` y con `search_path = ''`:

| Función                                      | Uso                                                                                                                                                                                                          |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `public.is_player_name_available(name text)` | Devuelve `true` si el nombre está libre y no es `INVITADO`. La pueden ejecutar `anon` y `authenticated`.                                                                                                     |
| `public.handle_new_user()`                   | Trigger `after insert on auth.users`. Si los metadatos traen `player_name`, crea el perfil en la misma transacción. Si no lo traen (Google y GitHub), no hace nada. Ningún rol del cliente puede ejecutarla. |

La tabla `scores` y las vistas no cambian. `scores` sigue aceptando nombres de 1 a 12 caracteres para los invitados.

### Creación del perfil

- **Email:** `signUp` envía `player_name` en los metadatos y el trigger crea el perfil. Si el nombre ya está ocupado, tampoco se crea la cuenta.
- **Google y GitHub:** `/auth/player-name` inserta la fila en `profiles`.

### Sesión en el cliente

```ts
export type Session = {
  userId: string;
  name: string | null; // null: cuenta sin nombre de jugador todavía
} | null; // null: invitado

type SessionContextValue = {
  session: Session;
  isLoading: boolean; // true hasta conocer la sesión real
  refreshProfile: () => Promise<void>; // tras elegir nombre
  signOut: () => Promise<void>;
};
```

Convenciones:

- La sesión se guarda en las cookies de `@supabase/ssr`. Ya no se usa `localStorage`.
- El nombre se convierte a mayúsculas antes de validarlo y enviarlo.
- La página de origen viaja en el parámetro `next`. Si no es una ruta interna, se usa `/`.
- Mientras `isLoading` es `true`, el `Nav` no muestra "Iniciar Sesión".
- `lib/supabase/database.types.ts` se regenera con `npm run db:types`.

## Plan de implementación

Antes de escribir código de Next.js, leer en `node_modules/next/dist/docs/` las guías de `proxy`, Route Handlers y `cookies`. Las pantallas se diseñan con `/frontend-design`, reutilizando los estilos actuales de `/auth`.

1. **Base de datos.** Crear la migración `<timestamp>_profiles.sql` con la tabla, las políticas y las dos funciones. Aplicarla con `npm run db:push` y regenerar los tipos con `npm run db:types`. Prueba: los advisors de seguridad de Supabase no muestran avisos nuevos sin justificar.
2. **Guía y configuración.** Crear `references/auth-setup.md` con los pasos para:
   - Supabase: Site URL `http://localhost:3000`, URL de retorno `http://localhost:3000/auth/callback`, contraseña mínima de 8 y confirmación de email desactivada.
   - Google y GitHub: apps OAuth con la URL de retorno de Supabase.
   - Resend: SMTP con el remitente de pruebas.

   El usuario completa estos pasos en los paneles. Las claves se guardan en Supabase, no en el repositorio. El paso 5 necesita la configuración de Supabase, el 7 la de Google y GitHub, y el 8 la de Resend.

3. **Refresco de sesión.** Crear `proxy.ts` y `lib/supabase/proxy.ts`. Refrescan las cookies y redirigen de `/auth` a `/` si hay sesión. Las subrutas de `/auth` no se redirigen. Prueba: la app funciona igual que antes para un invitado.
4. **Utilidades.** Crear en `lib/auth/`:
   - `validation.ts`: nombre, email y contraseña.
   - `errors.ts`: errores de Supabase traducidos al español.
   - `redirect.ts`: validación de `next`.
5. **Sesión, registro y login con email.** En un mismo paso, para no dejar la app a medias:
   - `components/session-provider.tsx` lee la sesión de Supabase y el perfil, y borra `arcade-vault:session`.
   - `components/auth-form.tsx` contiene el formulario y `app/auth/page.tsx` lee `next`.
   - Se elimina `lib/session.ts` y se adaptan `nav.tsx`, `game-player.tsx` y `player-best-row.tsx`.

   Prueba: crear una cuenta, recargar, cerrar sesión y volver a entrar.

6. **Menú de cuenta.** Crear `components/account-menu.tsx` y usarlo en `nav.tsx`: desplegable en escritorio, "Cerrar sesión" en el panel móvil y botón "ELIGE TU NOMBRE" para cuentas sin nombre. El enlace "Iniciar Sesión" incluye `next`.
7. **Google y GitHub.** Crear `app/auth/callback/route.ts` y `app/auth/player-name/page.tsx`, y conectar los dos botones. El callback envía a `/auth/player-name` si la cuenta no tiene perfil. Prueba: primer acceso con cada proveedor.
8. **Recuperación de contraseña.** Crear `app/auth/forgot-password/page.tsx` y `app/auth/reset-password/page.tsx`, y añadir el enlace "¿Olvidaste tu contraseña?". Prueba: recorrido completo con el correo de la cuenta de Resend.
9. **Documentación.** Actualizar en `CLAUDE.md` las secciones de rutas, sesión y datos. Marcar esta spec como `Implemented`.

## Criterios de aceptación

**Registro y login con email**

- [ ] Crear una cuenta con nombre, email y contraseña válidos inicia la sesión y muestra el nombre en el `Nav`.
- [ ] Tras el registro existe una fila en `profiles` con el nombre en mayúsculas.
- [ ] Registrar un nombre ocupado o `INVITADO` muestra un error y no crea ninguna cuenta en `auth.users`.
- [ ] Un nombre de menos de 3 caracteres, de más de 12 o con caracteres no permitidos muestra un error sin enviar el formulario.
- [ ] Una contraseña de menos de 8 caracteres muestra un error sin enviar el formulario.
- [ ] Un login con email inexistente y otro con contraseña incorrecta muestran el mismo mensaje: "Email o contraseña incorrectos".
- [ ] El botón de mostrar contraseña alterna entre texto visible y oculto.
- [ ] Mientras se envía el formulario, el botón está desactivado.
- [ ] Con la confirmación de email activada en Supabase, el registro muestra "Revisa tu correo" sin cambiar código.

**Google y GitHub**

- [ ] El primer acceso con Google lleva a `/auth/player-name`, y al elegir nombre se crea el perfil.
- [ ] El primer acceso con GitHub hace lo mismo.
- [ ] Un segundo acceso con el mismo proveedor no vuelve a pedir el nombre.
- [ ] Si se abandona `/auth/player-name`, el `Nav` muestra "ELIGE TU NOMBRE" y se puede jugar como invitado.
- [ ] Cancelar el acceso en el proveedor devuelve a `/auth` con un mensaje de error.

**Sesión y navegación**

- [ ] La sesión se mantiene al recargar y al cerrar y volver a abrir el navegador.
- [ ] Al recargar con sesión iniciada, el `Nav` no muestra "Iniciar Sesión" en ningún momento.
- [ ] Al entrar desde `/games/asteroids`, se vuelve a `/games/asteroids`.
- [ ] `/auth?next=https://example.com` y `/auth?next=//example.com` llevan a `/` tras entrar.
- [ ] Visitar `/auth` con sesión iniciada redirige a `/`.
- [ ] "Cerrar sesión" funciona desde el desplegable de escritorio y desde el panel móvil.
- [ ] Pulsar el nombre en el `Nav` abre el menú y no cierra la sesión.
- [ ] La clave `arcade-vault:session` desaparece de `localStorage` al cargar la app.

**Recuperación de contraseña**

- [ ] `/auth/forgot-password` muestra el mismo mensaje exista o no el email.
- [ ] El enlace recibido en el correo de la cuenta de Resend abre `/auth/reset-password`, y la contraseña nueva permite entrar.
- [ ] Tras el cambio, la contraseña anterior ya no funciona.
- [ ] Abrir `/auth/reset-password` sin sesión, o usar un enlace caducado, muestra un error con un enlace para pedir otro.

**Invitado y puntuaciones**

- [ ] Sin cuenta se puede jugar a todos los juegos y guardar una puntuación.
- [ ] Con sesión, el modal "FIN DEL JUEGO" propone el nombre de jugador de la cuenta.
- [ ] "TU MEJOR MARCA" muestra las puntuaciones guardadas con el nombre de la cuenta.

**Seguridad y calidad**

- [ ] Un usuario no puede leer el perfil de otro ni modificar o borrar el suyo desde el cliente.
- [ ] El repositorio no contiene secretos de Google, GitHub ni Resend.
- [ ] Las cuatro pantallas de `/auth` se ven sin desbordes a 375 px y a 1280 px de ancho.
- [ ] `npm run lint` y `npm run build` terminan sin errores.

## Decisiones

**Alcance**

- **Sí:** dejar la vinculación de puntuaciones a cuentas para otra spec. Cambia RLS, vistas y leaderboard, y juntas harían una spec demasiado grande.
- **Sí:** mantener el modo invitado sin restricciones. La cuenta es opcional y no se bloquea ninguna ruta.
- **Sí:** incluir la recuperación de contraseña. Sin ella, quien la olvide pierde el acceso.
- **No:** pantalla de perfil. Con el nombre fijo, no tendría nada que editar.

**Acceso**

- **Sí:** email y contraseña, Google y GitHub. Los dos botones ya existían en `/auth` sin función.
- **Sí:** login con email. Es lo nativo en Supabase Auth.
- **No:** login con nombre de usuario. Obliga a buscar el email en el servidor.
- **Sí:** contraseña de 8 caracteres como mínimo y sin más reglas. La longitud protege más que obligar a usar símbolos.
- **Sí:** mantener `/auth` con dos pestañas. **No:** separar en `/login` y `/register`, porque la pantalla actual ya resuelve ambos casos.

**Correos**

- **Sí:** confirmación de email desactivada durante las pruebas, con el código preparado para los dos modos. Sin dominio verificado, Resend solo envía al correo de la propia cuenta y nadie más podría registrarse.
- **Sí:** SMTP de Resend. El proyecto ya usa Resend para el formulario de contacto, y el correo integrado de Supabase es solo para pruebas.

**Nombre de jugador**

- **Sí:** nombre único y sin cambios. Las puntuaciones se asocian por nombre, y cambiarlo las dejaría sueltas.
- **Sí:** permitir registrar nombres que ya están en el leaderboard. Así cada jugador recupera el suyo.
- **Sí:** pantalla "ELIGE TU NOMBRE" para Google y GitHub. **No:** nombre automático, porque después no se podría cambiar.
- **Sí:** dejar navegar a las cuentas sin nombre. **No:** redirigirlas siempre, porque añade una consulta en cada petición.
- **Sí:** crear el perfil con un trigger en el registro con email. La cuenta y el perfil se crean juntos o no se crean, y funciona aunque la confirmación esté activada.

**Sesión**

- **Sí:** leer la sesión en el cliente desde `SessionProvider`. **No:** leerla en el layout raíz, porque convertiría todas las rutas en dinámicas.
- **Sí:** borrar las sesiones simuladas de `localStorage`. No tienen email ni contraseña, así que no se pueden migrar.
- **Sí:** volver a la página de origen tras entrar, solo con rutas internas. Evita redirecciones a sitios externos.
- **Sí:** solo `http://localhost:3000` por ahora. La aplicación aún no está publicada.

## Riesgos

| Riesgo                                                                                                                                             | Mitigación                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Con la confirmación desactivada, alguien puede registrarse con un email ajeno y conservar el acceso si el dueño entra después con Google o GitHub. | Aceptado solo en pruebas. Activar la confirmación y revisar las cuentas existentes es obligatorio antes de publicar. |
| Un invitado puede guardar puntuaciones con el nombre de un usuario registrado.                                                                     | Limitación conocida, igual que hoy. La resuelve la spec de puntuaciones vinculadas a cuentas.                        |
| Alguien registra un nombre del leaderboard que usaba otra persona.                                                                                 | Aceptado: se lo queda el primero que lo registre.                                                                    |
| Dos personas eligen el mismo nombre a la vez.                                                                                                      | La restricción `unique` decide. La segunda ve el error de nombre ocupado.                                            |
| Un fallo en el trigger `handle_new_user` bloquea los registros.                                                                                    | El trigger solo inserta una fila. Se prueba con email, Google y GitHub antes de cerrar la spec.                      |
| El enlace de recuperación se abre en otro navegador y no funciona.                                                                                 | Se muestra un error con un enlace para pedir otro, y el correo se debe abrir en el mismo navegador.                  |
| Supabase no responde.                                                                                                                              | El usuario navega como invitado, y los formularios muestran un error de conexión.                                    |

## Lo que **no** está en esta spec

- Puntuaciones vinculadas a cuentas y protección de nombres frente a invitados.
- Confirmación de email activa y correos a cualquier usuario.
- Configuración de producción.
- Pantalla de perfil, avatar y cambio de nombre.
- Cambio de email y borrado de cuenta.
- Otros proveedores, enlaces mágicos y verificación en dos pasos.

Cada uno de estos puntos, si llega, va en su propia spec.
