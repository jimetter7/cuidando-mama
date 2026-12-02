# Cuidando a Mamá 💚

App familiar para organizar todo lo médico de mamá después del ACV: remedios, retiros en el consultorio, controles, exámenes, terapias en casa, bitácora y ficha de emergencia. Se comparte en la familia (con quien ustedes inviten), avisa al celular y se sincroniza con Google Calendar.

- **Android**: se instala desde Chrome como una app.
- **iPhone**: se usa desde Safari y se agrega a la pantalla de inicio (queda como app y recibe avisos).
- **Computador**: funciona en cualquier navegador.
- **Costo: $0.** Usa GitHub Pages + GitHub Actions (gratis en repos públicos) y Firebase en su plan gratuito.

---

## Qué tiene

| Sección | Qué hace |
|---|---|
| **Hoy** | Saludo con la **foto de la paciente** (al tocarla salen corazones) y una frase de cariño distinta cada día. Junto a la fecha, la **licencia en curso** ("día 3 de 30 de licencia médica"). Debajo, **4 herramientas fijas** que cada persona elige y un botón **+** con todas las demás: se usan con un toque y se dejan fijas **manteniendo apretado** el ícono. La 🔔 de arriba muestra los recordatorios pendientes. Si ya pasó la hora de algún remedio y nadie lo marcó, aparece **arriba de todo** ("Faltan marcar 3 remedios"), listo para tocar, con botón para marcar todos los de esa hora. Luego alertas, checklist de remedios del día y lo que viene en la semana. |
| **Remedios** | Nombre, dosis, horarios, cómo tomarlo, quién lo recetó, **fecha del próximo retiro en el consultorio** y cada cuántos días. "Próximos retiros" en un desplegable; el botón "Retirado" pide confirmación y calcula el siguiente retiro. Adherencia de los últimos 7 días. Foto de la receta. **Nota importante** destacada con ⚠️ (ej. "pedir receta renovada antes del retiro"), con aviso una semana antes del retiro. Cuando termina el tiempo indicado, el remedio pasa a **"Por revisar con el profesional"** (botones *Sigue dándose* / *Se suspendió*), y se recuerda en el próximo control. |
| **Citas → Calendario** | Calendario del mes, como Google Calendar (en el computador se ven los eventos escritos en cada día; en el celular, puntos de colores). Al tocar un día se abre el **resumen de ese día**: controles, exámenes, terapias, retiros, recordatorios, licencias, dosis marcadas y bitácora, con botones para agregar algo a esa fecha (control, terapia, presión, nota o recordatorio). Una terapia en un día futuro queda **agendada** y avisa 1 hora antes. El botón **Lista** muestra los próximos 30 días. |
| **Citas → Controles** | **Por agendar** (ej. "control en 3 meses", con fecha límite opcional y aviso para pedir la hora a tiempo) → programado → realizado. Fecha, hora, especialidad, profesional, lugar, motivo, quién acompaña, indicaciones del médico. "Agendar próximo" copia los datos y lo deja por agendar. |
| **Citas → Exámenes** | Por agendar (con fecha límite) → agendado → realizado/resultado. Preparación (ayuno, etc.) y fotos de la orden/resultado. |
| **Recordatorios en exámenes y controles** | En la ficha de cada examen o control: *Retirar resultados*, *Revisar resultados en línea*, *Pedir hora próximo control*… con aviso al celular el día elegido. |
| **Terapias** | Por especialidad (kine, fono, TO…), cada una con sus opciones: por ejemplo "María Ignacia" (particular) y "Kine del consultorio". Defines qué días le toca (ej. lunes a viernes) y la app pregunta **"¿Con quién tuvo kinesiología hoy?"**: tocas la opción o **"Hoy no le tocaba"**. Si nadie responde, llega un aviso a la hora elegida. También: registro de cada visita (llegó, se fue, qué trabajaron) y, si es particular, **valor por visita y ciclo de contratación**: mensual desde un día (ej. del 15 al 14) , **cada cierta cantidad de días** desde una fecha (ej. cada 30 días desde el 15 nov) o **elegidos en un calendario** (tocando el primer y último día de cada intervalo; pueden ser de distinto largo, y después del último se repiten solos): las visitas se agrupan por ciclo con total y lo que falta pagar. |
| **Pagos a terapeutas** | En Terapias (o Más): por cada terapeuta particular, el ciclo en curso, los días que vino, cuánto suma y cuánto se le debe (incluye ciclos anteriores sin pagar), con botón **"Pagué este ciclo"**. También aparece en la ficha de cada profesional. |
| **Bitácora** | Presión (con gráfico), glucosa, peso, ánimo, caídas, avances y notas. Ideal para mostrar en el control con el neurólogo. |
| **Recordatorios** | **Licencias médicas** (herramienta "Licencia" en Hoy: primer día y cuántos días; calcula cuándo termina, puede mostrar los días en Hoy y avisar antes para renovarla), trámites, pagos, recetas, vacunas, compras u otros. Se pueden repetir cada semana, mes o año, y cada uno elige con cuánta anticipación avisar. |
| **Ficha de emergencia** | Diagnósticos, ACV, alergias, grupo sanguíneo, previsión, remedios actuales (automático) y contactos. Imprimible. |
| **Profesionales** | Directorio con llamar/WhatsApp. Se agregan solos al escribirlos en cualquier formulario. |
| **Agenda telefónica** | Todos los números en un lugar: familia y cercanos, profesionales con teléfono, farmacia, servicios, los contactos de la ficha de emergencia y los números de emergencia de Chile (SAMU 131, Bomberos 132, Carabineros 133, Salud Responde). Llamar o WhatsApp con un toque. |
| **Ajustes → Apariencia y Paciente** | **Temas de color** (Bosque, Lavanda, Océano, Durazno, Rosa, Girasol, Noche) y modo claro, oscuro o automático; cada persona elige el suyo. En **Paciente**: cómo le decimos, su nombre y su **foto** (se guarda achicada en la base de datos, solo la ven los miembros; no queda en el repositorio público). |
| **Ajustes → Historial de cambios** | Todo lo que se hizo en los últimos 3 días (quién y cuándo), con botón **Deshacer** en cada cambio, por si algo se apretó sin querer. Se borra solo después de 3 días. |
| **Ajustes → Datos** | **Copia de seguridad** (descarga un archivo con todo), **Restaurar** desde ese archivo y **Restablecer de fábrica** (borra todo y deja la app como nueva; pide escribir BORRAR y ofrece descargar una copia antes). Solo para quien administra. |
| **Usuarios** | Invitas por correo Gmail con permiso **Administrador**, **Editor** o **Solo lectura**. |
| **Avisos push** | Hora de los remedios y, **15 minutos después**, "¿ya le dieron los remedios?" si nadie los marcó; controles por agendar, retiro (2 días antes y el mismo día), control (día anterior y 2 h antes), examen + preparación, terapia (1 h antes), "registra la visita" y recordatorios (con la anticipación elegida, el mismo día y al día siguiente si no se marcó). Cada persona elige cuáles recibir. |
| **Google Calendar** | Calendario compartido **"Salud Mamá"** que se llena y se actualiza solo: controles con ✓ realizado o ✗ cancelado, terapias día por día (agendada, "le toca", ✓ realizada, ✗ cancelada, ❔ sin registrar), exámenes, retiros, recordatorios y licencias. En **Ajustes → Google Calendar** se elige qué se anota (el horario de cada remedio viene apagado). |

## Cómo funciona

```
 Celular Android ─┐                         ┌─> Notificaciones push a cada celular
 iPhone (Safari) ─┼──>  Firebase  <──  Robot (GitHub Actions, cada 15 min)
 Computador ──────┘   (base de datos             └─> Google Calendar "Salud Mamá"
                       + ingreso con Google)
 La web se publica gratis en GitHub Pages.
```

**Privacidad:** el repositorio de GitHub es público, pero **solo contiene el código**. Los datos de mamá viven en Firebase y las reglas de seguridad solo dejan entrar a los correos invitados. Los registros del robot en GitHub no muestran nombres, remedios ni correos. **Nunca subas al repositorio el archivo de la "clave privada"** (paso 5).

---

## Probarla ahora (modo demo)

Sin configurar nada, la app funciona con datos de ejemplo guardados solo en tu computador:

```powershell
node tools/serve.mjs
```

y abre <http://localhost:5173>. Si Firebase ya está configurado, abre <http://localhost:5173/?demo> para ver los datos de ejemplo sin tocar los reales (también funciona en la dirección publicada, agregando `?demo`).

## Hacer cambios o agregar funciones

1. Abre Claude Code en esta carpeta y pide el cambio en palabras simples (por ejemplo: *"agrega un recordatorio para…"*).
2. Claude lo programa y lo prueba en modo demo (`?demo`), sin tocar los datos reales.
3. Cuando te parezca bien, Claude lo sube a GitHub: en 1–2 minutos la web se actualiza sola y los celulares toman la versión nueva al abrir la app.
4. Si el cambio agrega un tipo de dato nuevo, también hay que actualizar las **reglas de Firestore** (paso 2.3) con el archivo `firestore.rules` y tu correo.

---

## Puesta en marcha (≈ 40 minutos, una sola vez)

### Paso 1 — GitHub

1. Crea una cuenta en <https://github.com> (si no tienes).
2. Crea un repositorio **público** llamado, por ejemplo, `cuidando-mama`.
3. Sube todos los archivos de esta carpeta (Claude puede hacerlo por ti con `gh`).
4. En el repositorio: **Settings → Pages → Build and deployment → Source: "GitHub Actions"**.
5. Tu app quedará en: `https://TU-USUARIO.github.io/cuidando-mama/`

### Paso 2 — Firebase (base de datos y login)

1. Entra a <https://console.firebase.google.com> con tu cuenta Google → **Crear un proyecto** (puedes desactivar Google Analytics).
2. **Authentication** → Comenzar → pestaña *Sign-in method* → **Google** → Habilitar → elige tu correo de asistencia → Guardar.
   Luego en *Settings → Dominios autorizados* → **Agregar dominio** → `TU-USUARIO.github.io`.
3. **Firestore Database** → Crear base de datos → ubicación **`southamerica-west1` (Santiago)** → modo producción.
   Ve a la pestaña **Reglas**, borra lo que hay, pega el contenido de [`firestore.rules`](firestore.rules) **cambiando ahí mismo `tu-correo@gmail.com` por tu correo**, y toca **Publicar**. (No guardes tu correo en los archivos del repositorio: es público.)
4. ⚙️ **Configuración del proyecto → General → Tus apps** → ícono web `</>` → nombre "web" (sin Hosting) → **Registrar**. Copia los valores de `firebaseConfig`.
5. ⚙️ **Configuración del proyecto → Cloud Messaging → Certificados push web → Generar par de claves**. Copia la clave.

### Paso 3 — Configurar la web

Edita [`web/config.js`](web/config.js):

```js
firebase: { apiKey: "...", authDomain: "...", projectId: "...", storageBucket: "...", messagingSenderId: "...", appId: "..." },
vapidKey: "la clave del paso 2.5",
patientName: "Mamá",
```

Sube el cambio a GitHub. En la pestaña **Actions** verás "Publicar web" ✅ y en 1–2 minutos la app estará en línea. Entra, toca **Ingresar con Google** y quedas con permiso de administrador.

### Paso 4 — Instalar en los celulares

- **Android (Chrome):** abre la dirección → menú ⋮ → **Instalar app**.
- **iPhone (Safari):** abre la dirección → botón **Compartir** → **Agregar a pantalla de inicio** → abre la app desde el nuevo ícono.

Luego en **Más → Ajustes → Activar notificaciones** (en cada celular).

### Paso 5 — Robot de avisos y Google Calendar

1. Firebase ⚙️ **Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada**. Se descarga un archivo `.json`. **Es secreto.**
2. En GitHub: repositorio → **Settings → Secrets and variables → Actions → New repository secret**
   - Nombre: `FIREBASE_SERVICE_ACCOUNT`
   - Valor: abre el `.json` con el Bloc de notas, copia **todo** y pégalo.
   - Guarda y **borra el archivo `.json`** de tu computador.
3. Habilita la API de Calendar: entra a <https://console.cloud.google.com/apis/library/calendar-json.googleapis.com>, elige arriba el proyecto de Firebase y toca **Habilitar**.
4. En GitHub → **Actions → "Robot de recordatorios" → Run workflow**. Debe terminar en ✅. Desde ahí corre solo cada 15 minutos.

Cada usuario recibirá un correo de Google *"compartió el calendario Salud Mamá"*: con aceptarlo aparece en su Google Calendar (también está el botón **Agregar a mi Google Calendar** en Ajustes).

> Tip: en Google Calendar → Configuración → "Salud Mamá" → *Notificaciones de eventos*, pon "30 minutos antes" para tener un segundo aviso desde Calendar.

### Paso 6 — Invitar a tu hermana y a otros

**Más → Usuarios → Invitar**: su correo Gmail y el permiso. Mándale el enlace de la app. Ella entra con Google, instala la app en su iPhone (paso 4) y activa sus notificaciones.

---

## Problemas frecuentes

| Problema | Solución |
|---|---|
| "Este dominio no está autorizado" al ingresar | Falta el paso 2.2 (dominios autorizados). |
| "Aún no tienes acceso" | Esa cuenta no está invitada. Si es tu cuenta principal, revisa que tu correo esté bien escrito en las reglas publicadas en Firebase (paso 2.3). |
| "Sin permiso para leer datos" | Revisa que publicaste las reglas del paso 2.3 con tu correo. |
| En iPhone no aparece "Activar notificaciones" | Debe abrirse desde el ícono de la pantalla de inicio (no desde Safari) y tener iOS 16.4 o superior. |
| Los avisos llegan unos minutos tarde | Normal: GitHub a veces atrasa las tareas programadas. Para algo crítico, apóyate también en los avisos de Google Calendar. |
| El calendario no aparece | Mira **Ajustes → Google Calendar**: ahí se muestra el error (por ejemplo, falta habilitar la API del paso 5.3). |
| El robot dejó de correr | GitHub pausa tareas programadas tras 60 días sin cambios; el robot hace un pequeño commit para evitarlo. Si pasa, entra a *Actions* y reactívalo. |

**Límites gratuitos:** Firebase permite 50.000 lecturas y 20.000 escrituras al día, y 1 GB de datos: de sobra para una familia. Las fotos se comprimen automáticamente (~200–400 KB). Los PDF deben pesar menos de 900 KB (si no, sácales una foto).

**Zona horaria:** por defecto `America/Santiago`. Si es otra, cámbiala en `web/config.js` y crea en GitHub (*Settings → Secrets and variables → Actions → Variables*) la variable `TIME_ZONE`.

---

## Estructura

```
web/                 La app (HTML + CSS + JavaScript, sin compilación)
  config.js          ← lo único que tienes que editar
  js/views/          Pantallas (hoy, remedios, citas, terapias, bitácora…)
  sw.js              Funciona sin internet y muestra las notificaciones
server/              El robot: recordatorios + Google Calendar
  run.mjs            Se ejecuta cada 15 min en GitHub Actions
  test.mjs           Pruebas:  cd server && npm test
firestore.rules      Reglas de seguridad de la base de datos
.github/workflows/   Publicación de la web y robot programado
tools/serve.mjs      Servidor local para probar
```

> Esta app es una ayuda para organizarse. No reemplaza las indicaciones del equipo médico.
