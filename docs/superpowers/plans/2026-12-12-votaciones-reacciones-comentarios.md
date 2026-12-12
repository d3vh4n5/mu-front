# Votaciones, reacciones y comentarios en noticias: plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Noticias de tipo votación con requisitos y control de IP, y reacciones y comentarios activables por noticia.

**Architecture:** La API (Nest + Prisma, SQL Server) suma una migración, reglas puras en `poll-rules.ts`, un servicio de interacciones y tres controladores (público, cuenta y admin). La web (Astro) renderiza en el servidor el estado público de la noticia. Si hay sesión, el navegador pide el estado de la cuenta por el BFF (`/api/account/...`), y todas las acciones devuelven el estado completo actualizado. El admin suma campos al editor y un panel de votos.

**Tech Stack:** NestJS, Prisma (mssql), class-validator, Jest (API); Astro, TypeScript, `node --test` (web).

**Spec:** `mu-front/docs/superpowers/specs/2026-12-12-votaciones-reacciones-comentarios-design.md`

## Global Constraints

- Repos: `Mu Campana/mu-api-backend` (rutas `src/...`, `prisma/...`) y `Mu Campana/mu-front`. Commits en cada repo con `-c user.name="Juan Basgall" -c user.email="juanangelbasgall@hotmail.com"` y la línea `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Migración `19_news_interactions`. Se aplica a mano solo sobre `MuOnlineWeb` (contenedor `mu99b_sql`, puerto 14333) con `sqlcmd -I`, y después `npx prisma migrate resolve --applied 19_news_interactions`. **Nunca sobre `MuOnline`.**
- Reacciones (código → emoji, en este orden): `like` 👍, `dislike` 👎, `love` ❤️, `haha` 😂, `wow` 😮, `sad` 😢, `angry` 😡, `fire` 🔥, `party` 🎉, `think` 🤔.
- Votación: de 2 a 6 opciones de 1 a 80 caracteres. Requisitos por defecto: antigüedad 7 días, resets 0, horas 0.
- Comentarios: texto plano de 1 a 500 caracteres, uno cada 30 s por cuenta, 30 por página, del más viejo al más nuevo.
- `AllowReactions` y `AllowComments` en 0 por defecto. Apagados = la web no los muestra y la API rechaza escrituras. Los datos no se borran.
- Las IPs solo salen por endpoints `admin/...`. Los comentarios nunca muestran el nombre de usuario de la cuenta.
- Textos de error de la API en español, como el resto.

## Review Focus

1. Comentario con HTML (`<img src=x onerror=alert(1)>`): se ve como texto literal. La web lo pinta con `textContent`, nunca con `innerHTML` (Task 7, paso manual en Task 9).
2. Dos votos simultáneos de la misma cuenta: el índice único rechaza el segundo y la API responde 409 "Ya votaste en esta votación", no un 500 (Task 4).
3. Votar en una votación cerrada, o con una opción de otra noticia: 400 (Task 4).
4. Reaccionar o comentar en una noticia sin publicar, o con la casilla apagada: 404 o 403, y no se escribe nada (Task 4).
5. Jugadores del cliente web: todos llegan al juego con la IP del puente. Ese voto guarda `GameIp = null` y no queda marcado como sospechoso por eso (Tasks 2 y 4).

---

### Task 1: Migración y esquema Prisma (API)

**Files:**
- Create: `prisma/migrations/19_news_interactions/migration.sql`
- Modify: `prisma/schema.prisma`

**Interfaces:**
- Produces: modelos Prisma `NewsPoll`, `NewsPollOption`, `NewsPollVote`, `NewsReaction` y `NewsComment`, y `News.AllowReactions` / `News.AllowComments`.

- [ ] **Step 1: Escribir `migration.sql`** con el mismo envoltorio TRY/TRAN que `3_news`:
  - `ALTER TABLE News ADD AllowReactions BIT NOT NULL CONSTRAINT DF_News_AllowReactions DEFAULT 0, AllowComments BIT NOT NULL CONSTRAINT DF_News_AllowComments DEFAULT 0`.
  - `NewsPoll`: `NewsId INT` PK (FK a `News.Id` ON DELETE CASCADE), `ClosesAt DATETIME NULL`, `MinAccountAgeDays INT NOT NULL DEFAULT 7`, `MinResets INT NOT NULL DEFAULT 0`, `MinOnlineHours INT NOT NULL DEFAULT 0`.
  - `NewsPollOption`: `Id INT IDENTITY` PK, `NewsId INT` (FK a `NewsPoll` ON DELETE CASCADE), `Position TINYINT`, `Label NVARCHAR(80)`. Índice `IX_NewsPollOption_NewsId`.
  - `NewsPollVote`: `Id INT IDENTITY` PK, `NewsId INT` (FK a `NewsPoll` ON DELETE CASCADE), `OptionId INT` (FK a `NewsPollOption`, NO ACTION, para evitar cascadas múltiples), `Account VARCHAR(10)`, `CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP`, `WebIp VARCHAR(45) NULL`, `GameIp VARCHAR(15) NULL`, `Annulled BIT DEFAULT 0`, `AnnulledBy VARCHAR(10) NULL`, `AnnulledAt DATETIME NULL`. **`UNIQUE UX_NewsPollVote_NewsId_Account (NewsId, Account)`**.
  - `NewsReaction`: PK `(NewsId, Account)`, `NewsId` FK a `News` ON DELETE CASCADE, `Reaction VARCHAR(10)`, `CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP`.
  - `NewsComment`: `Id INT IDENTITY` PK, `NewsId` FK a `News` ON DELETE CASCADE, `Account VARCHAR(10)`, `CharacterName VARCHAR(10)`, `Body NVARCHAR(500)`, `CreatedAt DATETIME DEFAULT CURRENT_TIMESTAMP`, `DeletedAt DATETIME NULL`, `DeletedBy VARCHAR(10) NULL`. Índices `IX_NewsComment_NewsId_Id (NewsId, Id)` y `IX_NewsComment_Account_CreatedAt (Account, CreatedAt)`.
  - Como `NewsPollOption` ya borra en cascada, la FK de `NewsPollVote.NewsId` puede chocar con "multiple cascade paths". Si SQL Server la rechaza, dejarla NO ACTION y borrar los votos a mano en el servicio antes de borrar la encuesta (Task 3).
- [ ] **Step 2: Reflejarlo en `schema.prisma`** con nombres `map:` iguales a los constraints, relaciones desde `News` y comentarios `///` como los del modelo `News`.
- [ ] **Step 3: Aplicar sobre `MuOnlineWeb`**
  Run: `sqlcmd -S localhost,14333 -U sa -P <ver memoria entorno-web-local> -d MuOnlineWeb -I -i prisma/migrations/19_news_interactions/migration.sql` y después `npx prisma migrate resolve --applied 19_news_interactions`.
  Expected: sin errores. `npx prisma migrate status` dice que está al día.
- [ ] **Step 4: Generar el cliente y compilar**
  Run: `npx prisma generate && npm run build`. Expected: compila.
- [ ] **Step 5: Commit** (`prisma/`): "news: migración 19 de votaciones, reacciones y comentarios"

### Task 2: Reglas puras de votación y reacciones (API)

**Files:**
- Create: `src/modules/news/poll-rules.ts`
- Test: `src/modules/news/poll-rules.spec.ts`

**Interfaces:**
- Produces:
  - `REACTIONS = ['like','dislike','love','haha','wow','sad','angry','fire','party','think'] as const`, `type ReactionCode`, `isReaction(v: unknown): v is ReactionCode`
  - `type PollRequirements = { minAccountAgeDays: number; minResets: number; minOnlineHours: number }`
  - `type VoterProfile = { createdAt: Date | null; onlineHours: number; bestResets: number; hasMasterReset: boolean }`
  - `accountCutoff(publishedAt: Date, minAccountAgeDays: number): Date`. Es `publishedAt` menos N días.
  - `checkEligibility(req: PollRequirements, publishedAt: Date, voter: VoterProfile): { ok: true } | { ok: false; reason: string }`
  - `isPollClosed(closesAt: Date | null, now: Date): boolean`. Cerrada si `closesAt <= now`.
  - `suspiciousVoteIds(votes: { id: number; webIp: string | null; gameIp: string | null }[]): Set<number>`
  - `tally(optionIds: number[], votes: { optionId: number; annulled: boolean }[]): { total: number; counts: { optionId: number; votes: number }[] }`

- [ ] **Step 1: Tests que fallan** (`poll-rules.spec.ts`):
  - `checkEligibility` con 7 días y publicada el `2026-12-12T15:00Z`: `createdAt 2026-12-05T14:00Z` → ok. `createdAt 2026-12-06T00:00Z` → `{ ok:false, reason:'Tu cuenta tiene que haberse creado antes del 05/12/2026' }` (fecha `es-AR`, zona `America/Argentina/Buenos_Aires`).
  - `createdAt null` con antigüedad > 0 → `reason 'No pudimos verificar la antigüedad de tu cuenta'`. Con antigüedad 0 → ok.
  - `minResets 3`: `bestResets 2` sin master → `'Necesitás un personaje con al menos 3 resets'`. `bestResets 0` con `hasMasterReset` → ok.
  - `minOnlineHours 10`, `onlineHours 9` → `'Necesitás al menos 10 horas jugadas'`.
  - El orden de chequeo es antigüedad, después resets, después horas, y devuelve el primero que falla.
  - `suspiciousVoteIds([{id:1,webIp:'a',gameIp:null},{id:2,webIp:'a',gameIp:'x'},{id:3,webIp:'b',gameIp:'x'},{id:4,webIp:'c',gameIp:null}])` → `{1,2,3}`. Las IPs `null` nunca coinciden entre sí (id 4 no queda marcado).
  - `tally([10,11], [{optionId:10,annulled:false},{optionId:10,annulled:true},{optionId:11,annulled:false}])` → `{ total:2, counts:[{optionId:10,votes:1},{optionId:11,votes:1}] }`.
  - `isReaction('fire')` es true e `isReaction('💩')` es false.
- [ ] **Step 2:** `npx jest src/modules/news/poll-rules.spec.ts`. Expected: FAIL (no existe el módulo).
- [ ] **Step 3: Implementar** las funciones de arriba en `poll-rules.ts`. Sin dependencias de Nest ni Prisma.
- [ ] **Step 4:** el mismo comando. Expected: PASS.
- [ ] **Step 5: Commit**: "news: reglas de elegibilidad, IPs sospechosas y conteo de votos"

### Task 3: El ABM de noticias guarda votación y casillas (API)

**Files:**
- Modify: `src/modules/news/dto/news.dto.ts`, `src/modules/news/news.service.ts`
- Test: `src/modules/news/dto/news.dto.spec.ts`, `src/modules/news/news.service.spec.ts`

**Interfaces:**
- Consumes: modelos de Task 1.
- Produces:
  - `NEWS_CATEGORIES = ['novedad','evento','mantenimiento','votacion']`.
  - `NewsPollDto { options: string[]; closesAt?: string | null; minAccountAgeDays: number; minResets: number; minOnlineHours: number }`. Rangos: opciones 2–6 de 1–80 caracteres con trim, antigüedad 0–365, resets 0–9999, horas 0–100000. `closesAt` es ISO o null.
  - `CreateNewsDto` suma `allowReactions?: boolean`, `allowComments?: boolean` (ausente = false) y `poll?: NewsPollDto` (`@ValidateNested`, `@Type`).
  - El admin (`toAdmin`) suma `allowReactions`, `allowComments` y `poll: null | { options: {id,label}[]; closesAt: string|null; minAccountAgeDays; minResets; minOnlineHours; votes: number; locked: boolean }`. `locked` = tiene al menos un voto, anulados incluidos.
  - `toPublic` suma `allowReactions` y `allowComments`.

- [ ] **Step 1: Tests que fallan:**
  - DTO: `poll.options` con 1 o con 7 elementos → error. Una opción de 81 caracteres → error. `category:'votacion'` es válida.
  - Servicio: `create` con `category:'votacion'` y sin `poll` → `BadRequestException('Cargá las opciones de la votación')`.
  - `create` de votación → crea `NewsPoll` y las opciones con `Position` 0..n-1 y labels recortados.
  - `update` con votos y opciones distintas → `BadRequestException('La votación ya tiene votos: no se pueden cambiar las opciones')`. Con votos y otra categoría → `BadRequestException('La votación ya tiene votos: no se puede cambiar la categoría')`. Con votos, mismas opciones y otros requisitos o `closesAt` → actualiza solo `NewsPoll`.
  - `update` sin votos → reemplaza las opciones. Pasar de votación a otra categoría sin votos → borra la encuesta.
  - `allowReactions` y `allowComments` ausentes → se guardan en false.
- [ ] **Step 2:** `npx jest src/modules/news`. Expected: FAIL.
- [ ] **Step 3: Implementar.** Escribir dentro de `prisma.$transaction`. Al leer, incluir `Poll: { include: { Options: { orderBy: { Position: 'asc' } }, _count: { select: { Votes: true } } } }`.
- [ ] **Step 4:** `npx jest src/modules/news`. Expected: PASS, incluidos los tests viejos.
- [ ] **Step 5: Commit**: "news: categoría votación y casillas de reacciones y comentarios en el ABM"

### Task 4: Interacciones para jugadores (API)

**Files:**
- Create: `src/modules/news/news-interactions.service.ts`, `src/modules/news/news-interactions.controller.ts`, `src/modules/news/dto/news-interactions.dto.ts`
- Modify: `src/modules/news/news.module.ts`
- Test: `src/modules/news/news-interactions.service.spec.ts`

**Interfaces:**
- Consumes: `poll-rules.ts` (Task 2), `webClientIps()` de `src/modules/play/web-client.ts`, `loadStaffNames()` de `src/modules/tickets/staff-names.ts`, `ADMIN_CONTROL_CODES` de `src/common/guards/admin.guard.ts`, `realClientIp` y `writeAdminAudit`.
- Produces el tipo de respuesta que también copia la web (Task 6):
  ```ts
  type NewsInteractions = {
    newsId: number;
    reactions: null | { counts: Record<ReactionCode, number>; mine: ReactionCode | null };
    comments: null | { page: number; pages: number; total: number;
      items: { id: number; character: string; body: string; createdAt: string; mine: boolean }[] };
    poll: null | {
      options: { id: number; label: string }[];
      closesAt: string | null; closed: boolean;
      requirements: { minAccountAgeDays: number; minResets: number; minOnlineHours: number; accountCreatedBefore: string | null };
      myVote: number | null;
      eligibility: null | { ok: true } | { ok: false; reason: string };
      results: null | { total: number; counts: { optionId: number; votes: number }[] };
    };
    viewer: null | { isAdmin: boolean; characters: { name: string; resets: number }[] };
  };
  ```
  - `reactions` y `comments` son null cuando su casilla está apagada. `poll` es null si la noticia no es una votación. `viewer`, `myVote` y `eligibility` son null sin sesión.
  - `results` solo viene si `myVote != null` o si la votación está cerrada.
  - `viewer.characters`: primero el personaje GM de la cuenta (de `loadStaffNames`), después por resets de mayor a menor.
- Servicio `NewsInteractionsService`:
  - `get(newsId: number, account: string | null, commentsPage = 1): Promise<NewsInteractions>`
  - `vote(newsId: number, account: string, optionId: number, webIp: string | undefined): Promise<NewsInteractions>`
  - `react(newsId: number, account: string, reaction: ReactionCode | null): Promise<NewsInteractions>`
  - `comment(newsId: number, account: string, body: string, character: string): Promise<NewsInteractions>`
  - `deleteComment(newsId: number, account: string, commentId: number, ip?: string): Promise<NewsInteractions>`
- Rutas:
  - `GET news/:id/interactions?commentsPage=N` con `ApiKeyGuard`.
  - Con `ApiKeyGuard` + `JwtAuthGuard` en `account/news`: `GET :id/interactions`, `POST :id/vote {optionId}`, `POST :id/reaction {reaction: code|null}`, `POST :id/comments {body, character}`, `DELETE :id/comments/:commentId`. Las escrituras llevan `@Throttle({ default: { limit: 30, ttl: 60_000 } })`.

- [ ] **Step 1: Tests que fallan** (mock de Prisma como en `news.service.spec.ts`):
  - Una noticia no visible (sin publicar o con fecha futura) → `NotFoundException` en `get`, `vote`, `react` y `comment`.
  - `react` o `comment` con la casilla apagada → `ForbiddenException('Las reacciones están desactivadas en esta noticia')` o `ForbiddenException('Los comentarios están desactivados en esta noticia')`.
  - `vote`: votación cerrada → `BadRequestException('La votación está cerrada')`. Opción de otra noticia → `BadRequestException('Opción inválida')`. Sin cumplir requisitos → `ForbiddenException(<reason de checkEligibility>)`.
  - `vote` cuando `create` lanza Prisma `P2002` → `ConflictException('Ya votaste en esta votación')`.
  - `vote` guarda `WebIp` y `GameIp = MEMB_STAT.IP`. Si esa IP está en `webClientIps()`, guarda `GameIp = null`.
  - `get` sin votar y abierta → `results: null`. Después de votar → `results` con el conteo sin anulados.
  - La respuesta de `get` y la de `vote` no contienen las claves `webIp` ni `gameIp` en ningún nivel (`JSON.stringify` no las incluye).
  - `react(..., 'fire')` hace upsert, y `react(..., null)` borra la reacción.
  - `comment`: un personaje que no es de la cuenta → `BadRequestException('Elegí un personaje de tu cuenta')`. Un comentario de la misma cuenta hace menos de 30 s → `HttpException('Esperá unos segundos antes de volver a comentar', 429)`. Un body con solo espacios → `BadRequestException`.
  - `deleteComment`: un comentario ajeno sin ser admin → `ForbiddenException`. Siendo admin → `DeletedAt` y `DeletedBy`, y un audit `news.comment.delete`. Siendo el autor → borra y no audita.
  - La lista de comentarios excluye los que tienen `DeletedAt`.
- [ ] **Step 2:** `npx jest src/modules/news/news-interactions`. Expected: FAIL.
- [ ] **Step 3: Implementar** el servicio, los DTOs (`optionId` int ≥ 1, `reaction` `IsIn(REACTIONS)` o null, `body` 1–500 con trim, `character` 1–10, `commentsPage` 1–1000) y los dos controladores. Registrarlos en `NewsModule`. Los datos del votante salen de `MEMB_INFO.appl_days`, `MEMB_STAT.OnlineHours` y el máximo `ResetCount` / `MasterResetCount` de `Character` por `AccountID`.
- [ ] **Step 4:** `npx jest src/modules/news && npm run build`. Expected: PASS y compila.
- [ ] **Step 5: Commit**: "news: votar, reaccionar y comentar desde la cuenta"

### Task 5: Panel de votos del admin (API)

**Files:**
- Modify: `src/modules/news/news-interactions.service.ts`, `src/modules/news/news-interactions.controller.ts`, `src/modules/news/news.module.ts`
- Test: `src/modules/news/news-interactions.service.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  type AdminPoll = {
    newsId: number; closesAt: string | null; closed: boolean;
    total: number; annulled: number;
    counts: { optionId: number; label: string; votes: number }[];
    votes: { id: number; account: string; optionId: number; optionLabel: string; createdAt: string;
      webIp: string | null; gameIp: string | null; annulled: boolean;
      annulledBy: string | null; annulledAt: string | null; suspicious: boolean }[];
  };
  ```
  - `adminPoll(newsId: number): Promise<AdminPoll>`, `setAnnulled(actor: AdminActor, newsId: number, voteId: number, annulled: boolean): Promise<AdminPoll>` y `closePoll(actor: AdminActor, newsId: number): Promise<AdminPoll>`.
  - Controlador `admin/news/:id/poll` (`ApiKeyGuard`, `JwtAuthGuard`, `AdminGuard`) con `GET ''`, `POST 'close'`, `POST 'votes/:voteId/annul'` y `POST 'votes/:voteId/restore'`.
- [ ] **Step 1: Tests que fallan:** `suspicious` sale de `suspiciousVoteIds` (Task 2) aplicado a todos los votos. Anular resta del conteo y suma a `annulled`, y escribe el audit `news.poll.annul`; restaurar escribe `news.poll.restore`. `closePoll` pone `ClosesAt = ahora` y audita `news.poll.close`. Un voto de otra noticia → `NotFoundException`.
- [ ] **Step 2:** `npx jest src/modules/news/news-interactions`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** `npx jest && npm run lint && npm run build`. Expected: todo en verde.
- [ ] **Step 5: Commit**: "news: panel de votos con anulación y cierre". Sumar ejemplos de las rutas nuevas a `docs/news.rest`.

### Task 6: Tipos, categorías y BFF (web)

**Files:**
- Modify: `src/lib/news.ts`, `src/pages/api/account/[...path].ts`, `src/pages/api/admin/[...path].ts`, `src/components/NewsList.astro` y `src/pages/news/[id].astro` (clase `cat-votacion`)
- Create: `src/lib/news-interactions.ts`, `src/lib/server/news-interactions.ts`

**Interfaces:**
- Produces:
  - En `src/lib/news.ts`: `NewsCategory` suma `'votacion'` con label `'Votación'`, y `PublicNews` suma `allowReactions` y `allowComments`.
  - En `src/lib/news-interactions.ts`: los tipos `NewsInteractions` y `AdminPoll` (copia de las Tasks 4 y 5) y `REACTIONS: { code: ReactionCode; emoji: string; label: string }[]` en el orden de Global Constraints.
  - En `src/lib/server/news-interactions.ts`: `fetchPublicInteractions(id: number, commentsPage?: number): Promise<NewsInteractions | null>`, con el mismo patrón y timeout que `fetchNews`.
  - BFF de cuenta: GET `^news\/\d{1,9}\/interactions$` (deja pasar el query `commentsPage`), POST `^news\/\d{1,9}\/(vote|reaction|comments)$`, DELETE `^news\/\d{1,9}\/comments\/\d{1,9}$`, y `export const DELETE = forward`.
  - BFF de admin: GET `^news\/\d{1,9}\/poll$` y POST `^news\/\d{1,9}\/poll\/(close|votes\/\d{1,9}\/(annul|restore))$`.
- [ ] **Step 1:** Implementar. Estilo de `cat-votacion`: `color: var(--color-succes)` o el que combine con la paleta existente.
- [ ] **Step 2:** `npx astro check` (o `npm run build:site`). Expected: sin errores de tipos.
- [ ] **Step 3: Commit**: "noticias: categoría votación, tipos y rutas del BFF"

### Task 7: Votación, reacciones y comentarios en la página de la noticia (web)

**Files:**
- Create: `src/components/NewsInteractions.astro`, `src/lib/client/news-interactions.ts`
- Modify: `src/pages/news/[id].astro`
- Test: `test/news-interactions.test.ts`

**Interfaces:**
- Consumes: Task 6.
- Produces (en `src/lib/client/news-interactions.ts`):
  - `pollMode(poll: NonNullable<NewsInteractions['poll']>, loggedIn: boolean): 'results' | 'login' | 'ineligible' | 'vote'`. Devuelve `results` si `poll.results` existe, `login` si no hay sesión, `ineligible` si la elegibilidad dio `ok:false` y `vote` en el resto.
  - `nextReaction(mine: ReactionCode | null, clicked: ReactionCode): ReactionCode | null`. Tocar la misma reacción la saca.
  - `percent(votes: number, total: number): number`. Entero redondeado, 0 si total es 0.
  - `mountNewsInteractions(root: HTMLElement, initial: NewsInteractions): void`
- [ ] **Step 1: Tests que fallan** (`node --test`): `pollMode` en los cuatro casos. `nextReaction('fire','fire') === null` y `nextReaction('fire','love') === 'love'`. `percent(1,3) === 33` y `percent(0,0) === 0`.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implementar.**
  - `[id].astro` pide `fetchPublicInteractions(id)` y monta `<NewsInteractions state={...} />` debajo del contenido, solo si hay votación, reacciones o comentarios.
  - El componente deja el estado en `data-state` (JSON) y el script llama a `mountNewsInteractions`. Al montar pide `/api/account/news/:id/interactions`. Si responde 401, se queda con el estado público.
  - Cada acción hace POST o DELETE por el BFF y vuelve a pintar con el estado que devuelve. Los errores de la API se muestran en línea.
  - Textos: "Iniciá sesión para votar" (enlace al login que ya usa la web), "Votar", "Ya votaste" y "N votos". Debajo de las opciones deshabilitadas va el motivo de `eligibility.reason`.
  - Comentarios: un select de personaje si hay más de uno (viene elegido el primero de `viewer.characters`), un textarea con `maxlength=500` y contador, y "Borrar" en los propios (en todos si `viewer.isAdmin`). Si hay más de una página, paginación con `commentsPage`.
  - **Todo texto que viene de usuarios se pinta con `textContent`.**
- [ ] **Step 4:** `npm test && npm run build:site`. Expected: PASS y compila.
- [ ] **Step 5: Commit**: "noticias: votar, reaccionar y comentar en la página de la noticia"

### Task 8: Editor y panel de votos en el admin (web)

**Files:**
- Create: `src/lib/client/news-poll-form.ts`, `src/lib/client/admin-news-poll.ts`
- Modify: `src/pages/admin.astro` (formulario `#newsForm`, `openNewsForm`, el submit y la lista de noticias)
- Test: `test/news-poll-form.test.ts`

**Interfaces:**
- Produces:
  - `pollFromInputs(raw: { options: string[]; closesAt: string; minAccountAgeDays: string; minResets: string; minOnlineHours: string }): NewsPollDto`. Recorta las opciones, descarta las vacías, pasa `closesAt` vacío a null y `datetime-local` a ISO, y deja los números vacíos en sus defaults (7/0/0).
  - `groupSuspicious(votes: AdminPoll['votes']): { ip: string; kind: 'web' | 'juego'; voteIds: number[] }[]`. Una entrada por IP compartida por 2 votos o más.
  - `mountPollPanel(container: HTMLElement, newsId: number): Promise<void>`
- [ ] **Step 1: Tests que fallan:**
  - `pollFromInputs({options:[' A ','','B'], closesAt:'', minAccountAgeDays:'', minResets:'2', minOnlineHours:''})` → `{ options:['A','B'], closesAt:null, minAccountAgeDays:7, minResets:2, minOnlineHours:0 }`.
  - `groupSuspicious` agrupa por `webIp` y por `gameIp` por separado y no incluye IPs null.
- [ ] **Step 2:** `npm test`. Expected: FAIL.
- [ ] **Step 3: Implementar en el editor:**
  - Option `votacion` en el select.
  - Un `fieldset#newsPollFields` visible solo con esa categoría, con:
    - Lista de opciones con "+ Opción" y "Quitar" (entre 2 y 6).
    - "Cierra el" (`datetime-local`, opcional).
    - "Cuenta creada al menos N días antes de publicar", "Resets mínimos" y "Horas jugadas mínimas".
  - Si `poll.locked`, las opciones y el select de categoría quedan deshabilitados, con la nota "Ya tiene votos: las opciones no se pueden cambiar".
  - En la fila de checks: "Permitir reacciones" y "Permitir comentarios".
  - En la lista, las votaciones tienen "Ver votos", que abre `mountPollPanel`. El panel muestra:
    - Barras por opción, total y anulados.
    - Grupos sospechosos arriba.
    - Una tabla de votos (cuenta, opción, fecha, IP web, IP juego, estado) con "Anular" o "Restaurar".
    - "Cerrar votación ahora", con confirmación.
- [ ] **Step 4:** `npm test && npm run build:site`. Expected: PASS y compila.
- [ ] **Step 5: Commit**: "admin: editor de votaciones y panel de votos"

### Task 9: Prueba de punta a punta en local

- [ ] **Step 1:** Levantar la API (`npm run start:dev`, puerto 3000) y la web (`npm run dev`, puerto 4321) contra `MuOnlineWeb`.
- [ ] **Step 2:** Con `admin`/`admin123`, crear una votación publicada con 3 opciones, antigüedad 0, reacciones y comentarios prendidos. Expected: se ve en `/news/<id>`.
- [ ] **Step 3:** Sin sesión: se ven las opciones, "Iniciá sesión para votar", los contadores de reacciones y los comentarios, y no hay resultados.
- [ ] **Step 4:** Con sesión: votar, después reaccionar y cambiar la reacción, y comentar `<img src=x onerror=alert(1)>`. Expected: aparecen los resultados, el comentario se ve como texto literal y no salta ningún alert. Comentar de nuevo antes de 30 s da error.
- [ ] **Step 5:** Poner la antigüedad en 3650 días con otra cuenta sin votar. Expected: aparece el motivo con la fecha.
- [ ] **Step 6:** En el admin, "Ver votos": aparecen las IPs. Anular → baja el total en la web. Restaurar → vuelve.
- [ ] **Step 7:** Apagar comentarios en la noticia. Expected: desaparecen de la web, y un POST directo a `/api/account/news/<id>/comments` da 403.
- [ ] **Step 8:** Contarle al usuario qué se probó y qué no. Cada repo queda con sus commits y sin push.
