# Noticias: votaciones, reacciones y comentarios

Fecha: 2026-12-12. Toca mu-front (web y panel admin) y mu-api-backend (API y base).

## Para qué

El staff quiere preguntarles a los jugadores sobre decisiones del server con
noticias de tipo votación, y dejar que reaccionen y comenten las noticias que
el staff elija. El resultado de una votación tiene que ser confiable: un voto
por persona, sin cuentas creadas para votar y sin multicuentas.

## Objetivos

- Nueva categoría de noticia **votación**: pregunta con opciones, un voto por cuenta.
- Requisitos por votación para frenar cuentas nuevas o vacías.
- Votos con la misma IP marcados como sospechosos en el admin, con opción de anularlos.
- **Reacciones** y **comentarios** en cualquier noticia, activables **por noticia**,
  apagados por defecto.

## Fuera de alcance

- Identificador de la PC por launcher (la opción C). Puede venir después.
- Mostrar votaciones, reacciones o comentarios en el launcher.
- Respuestas anidadas, edición de comentarios, menciones y notificaciones.

## Lo que haría que fallara aunque funcione

- Que alguien vote dos veces con la misma cuenta, o que una cuenta creada
  después de publicar la votación pueda votar.
- Que la IP de un jugador aparezca fuera del panel admin.
- Que el nombre de usuario (login) de una cuenta quede público por comentar.
- Que se cuenten votos anulados en el resultado.
- Que se puedan cambiar las opciones de una votación que ya tiene votos.

## Enfoques considerados

- **A. Solo requisitos por votación** (antigüedad de la cuenta, resets, horas jugadas).
  Corta las cuentas nuevas y no detecta multicuentas viejas.
- **B. A más avisos por IP (elegido).** Cada voto guarda la IP web y la última IP
  del juego. Los votos que comparten IP se marcan en el admin y el staff decide si
  los anula. No bloquea de forma automática porque mucha gente comparte IP sin hacer
  trampa (hermanos, cibers, CGNAT).
- **C. ID de la PC por launcher.** Es lo más firme, pero hay que tocar el launcher,
  obliga a usarlo para votar y se puede esquivar igual. Se descartó por ahora.

El usuario eligió la **B**.

## Lo que decidió el usuario

- La votación es una categoría más de noticia.
- Un voto por cuenta.
- Enfoque B contra cuentas nuevas y multicuentas.
- Interruptor de reacciones y otro de comentarios **en cada noticia**, apagados por defecto.
- Reacciones con más variedad que el set básico.

## Diseño

### Votación

- En el editor del admin, la categoría `votacion` muestra un bloque extra:
  - De 2 a 6 opciones de texto, hasta 80 caracteres cada una.
  - Fecha de cierre opcional. Si no tiene, queda abierta hasta que el staff la cierre a mano.
  - Requisitos, todos opcionales:
    - **Antigüedad**: la cuenta tiene que haberse creado (`MEMB_INFO.appl_days`) al menos
      N días antes de la fecha de publicación de la noticia. El corte es fijo, así que una
      cuenta creada después no llega a cumplirlo aunque pase el tiempo. Viene en 7 días.
    - **Resets mínimos**: algún personaje de la cuenta con `ResetCount` de N o más. Un
      `MasterResetCount` mayor a 0 también lo cumple. Viene en 0.
    - **Horas jugadas mínimas** (`MEMB_STAT.OnlineHours`). Viene en 0.
- El texto de la noticia (markdown) funciona como introducción de la pregunta.
- Las opciones solo se pueden editar mientras la votación no tenga votos. Con votos, el
  editor las muestra bloqueadas y tampoco deja cambiar la categoría (decisión propia).
- En la web:
  - Sin sesión: se ven las opciones y un "Iniciá sesión para votar".
  - Con sesión y sin cumplir los requisitos: se ven las opciones deshabilitadas y el
    motivo concreto (por ejemplo, "Tu cuenta tiene que haberse creado antes del 05/12/2026").
  - Con sesión y cumpliendo los requisitos: elige una opción y confirma. El voto no se
    puede cambiar.
  - Los resultados (barras con % y total) se ven después de votar o cuando cierra la
    votación. Antes de eso no se muestra ningún conteo.
- Un voto por cuenta y por votación, garantizado por un índice único en la base, no solo
  por el código.
- Con cada voto se guarda: cuenta, opción, fecha, IP web (la que informa el BFF con
  `x-client-ip`) y `MEMB_STAT.IP` de ese momento.
- En el admin, cada votación muestra:
  - El conteo por opción, que el staff ve siempre.
  - La lista de votos con cuenta, opción, fecha y las dos IPs.
  - Marcado como **sospechoso** cada voto cuya IP web o IP de juego coincida con la de
    otro voto de la misma votación, agrupados por IP.
  - **Anular** y **restaurar** cada voto. Un voto anulado no cuenta en ningún resultado
    y la cuenta no puede volver a votar. Las dos acciones quedan en el log de auditoría.
  - Un botón para cerrar la votación ya.
- Las IPs solo salen por los endpoints del admin.

### Reacciones

- Dos casillas nuevas en el editor de cualquier noticia, incluida la votación:
  "Permitir reacciones" y "Permitir comentarios". Las dos apagadas por defecto.
- Set fijo de 10: 👍 👎 ❤️ 😂 😮 😢 😡 🔥 🎉 🤔. Se guarda un código corto
  (`like`, `dislike`, `love`, `haha`, `wow`, `sad`, `angry`, `fire`, `party`, `think`) y
  no el emoji.
- Una reacción por cuenta y por noticia. Tocar otra la cambia y tocar la misma la saca.
- Todos ven el contador de cada reacción y se resalta la propia. Para reaccionar hay que
  tener sesión.
- Si se apaga la casilla, la web deja de mostrarlas y la API rechaza reacciones nuevas.
  Los datos quedan guardados y vuelven a aparecer si se prende de nuevo.

### Comentarios

- Solo con sesión, en texto plano (sin markdown ni HTML), de 1 a 500 caracteres.
- Se firman con **un personaje de la cuenta** y nunca con el nombre de usuario. Si la cuenta
  tiene más de uno, se elige al comentar y viene seleccionado el de más resets. Una cuenta
  sin personajes no puede comentar. Los admins eligen igual que cualquiera; viene seleccionado el personaje GM, como en los
  tickets, pero nunca se cae a la cuenta (decisión propia).
- Se muestran del más viejo al más nuevo, con personaje, fecha y texto. Si hay muchos, se
  pagina.
- Límite: un comentario cada 30 segundos por cuenta.
- El autor puede borrar los suyos y un admin puede borrar cualquiera desde la misma noticia.
  El borrado es lógico (queda en la base y no se muestra), y si lo hace un admin queda en
  el log de auditoría.
- Si se apaga la casilla: igual que con las reacciones, se ocultan y quedan guardados.

### Base de datos

- Migración `19_news_interactions` con el mismo formato que las anteriores (TRY/TRAN).
- `News` suma `AllowReactions` y `AllowComments` (BIT, default 0).
- Tablas nuevas:
  - Encuesta: una fila por noticia de votación, con cierre y requisitos.
  - Opciones.
  - Votos: único por cuenta y encuesta, con las dos IPs y el flag de anulado (quién y cuándo).
  - Reacciones: única por cuenta y noticia.
  - Comentarios: cuenta, personaje que firma, texto, fecha y borrado (quién y cuándo).
- En la base local `MuOnlineWeb` se aplica a mano con `sqlcmd -I` y después
  `prisma migrate resolve --applied`. Nunca sobre `MuOnline`.

## Queda en manos de quien lo construya

- Nombres exactos de tablas, columnas y endpoints, siguiendo el estilo de `News`.
- Cómo se pagina y se agrupa en la UI del admin, dentro de lo descrito.
- Si las interacciones de la web se cargan del lado del servidor o con fetch desde el cliente.
  La página de noticia hoy se renderiza en el servidor y la sesión es una cookie httpOnly que
  solo leen los endpoints de Astro.
