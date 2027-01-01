# Project: Study Manager

## Response language

**Always reply to the user in Brazilian Portuguese (pt-BR)**: explanations, questions, phase summaries and status reports. This specification is written in English only for precision. All UI text, code comments, commit messages and the README must also be in Brazilian Portuguese.

## Context

Study Manager is a web application for planning and tracking study time, built to fully replace the manual spreadsheets the user relies on today. The initial audience is a single user preparing for Brazilian public-sector exams (*concursos públicos*). It may later be sold to other students as standalone software with a one-time payment and no SaaS.

The user organizes subjects (*matérias*) under **study goals** (*objetivos*, e.g. "Polícia Federal", "Carreira Fiscal") and builds a **monthly plan** (*planejamento*): they pick subjects from any goal, assign weights and set a monthly hour target. The target is split across subjects in proportion to their weights. Study time is recorded through a **timer that requires explicit confirmation** or through **manual entries**. All history is shown in monthly and yearly **statistics**.

All data stays in the user's own browser. There is no server, no login and no cost. The user protects their data with file backups.

**Success criterion:** fully replace the manual spreadsheets.

## Your role

You are a senior software engineer building this project from scratch, strictly following this specification. Also follow the rules in the "Working rules" section at the end of this document.

## Scope

### MVP (build now)
- Goal and subject registration, with archiving
- Today tab: today's studies, timer, one-line month summary and subject list (Phase 10, simplification)
- Study timer with a state machine, confirmation, session recovery and sleep detection
- Statistics: year selector, Jan–Dec sub-tabs, yearly view, manual entries, editing of manual entries and soft deletion of records
- Settings: time zone, sound, notifications
- JSON backup and restore with validation, plus a backup reminder
- Installable PWA, 100% offline
- Study tracking: exam topics, reviews, weekly plan, study calendar and question results (Phase 10 addendum)
- Light and dark themes; desktop-first layout, responsive down to mobile

### Later (do NOT build now, but do not block it)
- Charts and dashboards
- Export to PDF, Excel and CSV
- Filters and extra indicators
- Cloud sync with login
- Desktop packaging (Tauri) for one-time-payment sales
- Dedicated mobile polish

### Out of scope
- AI, flashcards, question banks (statements and comments), fixed times of day in the calendar, integration with Google Calendar
- Multi-user, server, shared database

## Required stack

Use the current stable version of each item and pin versions in `package-lock.json`. Before installing, confirm every package exists and is the official one.

| Technology | Purpose |
|---|---|
| Node.js LTS + npm | Development environment |
| React + TypeScript (`strict` mode) | UI |
| Vite | Build and dev server |
| Tailwind CSS + shadcn/ui | Styling and components |
| React Router | Routing |
| Dexie + dexie-react-hooks | Local database (IndexedDB) with reactive queries |
| Zod | Validation of forms and imported backups |
| date-fns + @date-fns/tz | Dates and time zones |
| vite-plugin-pwa | Offline support and installation |
| Vitest + Testing Library + fake-indexeddb | Unit and component tests |
| Playwright | End-to-end tests |
| ESLint + Prettier | Code quality |

Do not add libraries outside this list without asking.

## Architecture and folder structure

Local-first SPA with no backend. Business rules live in **pure functions** in `src/domain`, with no dependency on React or Dexie, so they can be tested in isolation. **No derived value is stored in the database** (totals, per-subject targets, percentages): everything is computed from the base data.

```
study-manager/
├─ src/
│  ├─ app/              # layout, routes, providers, theme
│  ├─ db/               # Dexie schema, migrations, repositories
│  ├─ domain/           # pure rules: calculos.ts, codigo.ts, tempo.ts, cronometro.ts, backup.ts
│  ├─ features/
│  │  ├─ cadastro/
│  │  ├─ principal/
│  │  ├─ cronometro/
│  │  ├─ estatisticas/
│  │  ├─ configuracoes/
│  │  └─ backup/
│  ├─ components/ui/    # shadcn components
│  └─ lib/              # utilities (formatting, ids)
├─ public/sounds/       # alert sounds
├─ tests/e2e/           # Playwright
├─ .github/workflows/   # CI and deploy
└─ README.md
```

Table, field and identifier names stay in Portuguese, as defined below.

## Data model (IndexedDB via Dexie)

IDs are UUID v4 (`crypto.randomUUID()`). Timestamps are stored as ISO strings in UTC. Calendar dates are stored as `YYYY-MM-DD`, computed in the configured time zone.

### `objetivos` (study goals)
| Field | Type | Rule |
|---|---|---|
| id | string | PK |
| nome | string | Required, 1–60 chars, editable |
| sigla | string | Required acronym, 1–10 chars `[A-Z0-9]`, uppercased automatically, **unique and immutable** |
| ordem | number | Display order |
| ativo | boolean | `false` = archived |
| criadoEm, atualizadoEm | ISO string | |

Indexes: `&sigla`, `ordem`.

### `materias` (subjects)
| Field | Type | Rule |
|---|---|---|
| id | string | PK |
| objetivoId | string | FK, required, **immutable** |
| nome | string | Required, 1–60 chars, editable |
| codigo | string | Generated: `${nome.trim()}-${sigla}`, **unique**, never edited manually, recalculated when the name changes |
| descricao | string \| null | Optional, up to 500 chars |
| cor | string | Required hex color; default assigned in rotation from a 12-color palette; customizable |
| ordem | number | Order within the goal |
| ativo | boolean | `false` = archived |
| criadoEm, atualizadoEm | ISO string | |

Indexes: `&codigo`, `objetivoId`, `[objetivoId+ordem]`.

### `planejamento` (subjects in the current plan)
| Field | Type | Rule |
|---|---|---|
| materiaId | string | PK, FK |
| peso | number | Weight 0.1 to 100, step 0.1, default 1, never empty |
| adicionadoEm | ISO string | |

### `registros` (study history)
| Field | Type | Rule |
|---|---|---|
| id | string | PK |
| materiaId | string | FK |
| objetivoId | string | FK (copied for queries) |
| data | string `YYYY-MM-DD` | Date in the configured time zone, at the **start** of the session |
| inicio | ISO string \| null | Null for manual entries |
| fim | ISO string \| null | Null for manual entries |
| duracaoSeg | number | Effective duration in seconds, ≥ 60 |
| duracaoPlanejadaMin | number \| null | Null for manual entries |
| origem | `'cronometro' \| 'manual'` | |
| tipoEncerramento | `'concluido' \| 'antecipado' \| 'recuperado' \| 'manual'` | |
| excluidoEm | ISO string \| null | Soft delete; deleted records are excluded from all calculations |
| criadoEm, atualizadoEm | ISO string | |

Indexes: `data`, `materiaId`, `[materiaId+data]`.

The code shown in the history is always the subject's **current** code, resolved through `materiaId`.

### `sessaoAtiva` (at most one row, `id = 'atual'`)
| Field | Type |
|---|---|
| id | `'atual'` |
| materiaId | string |
| duracaoPlanejadaMin | number (1–480) |
| inicioEm | ISO string (first start) |
| segmentoInicioEm | ISO string \| null (null while paused) |
| acumuladoSeg | number (time from already closed segments) |
| ultimoHeartbeatEm | ISO string |
| estado | `'em_andamento' \| 'pausado' \| 'aguardando_confirmacao'` |
| tipoEncerramento | `'concluido' \| 'antecipado' \| 'recuperado' \| null` |
| fimEm | ISO string \| null |
| motivoPausaAutomatica | `'suspensao' \| 'recuperacao' \| null` |

### `configuracoes` (single row, `id = 'app'`)
| Field | Type | Default |
|---|---|---|
| metaMensalHoras | number \| null | null |
| fusoHorario | IANA string | browser time zone; if it cannot be detected, `America/Sao_Paulo` |
| somAtivo | boolean | true |
| somId | string | first available sound |
| volume | number 0–1 | 0.7 |
| notificacoesAtivas | boolean | false (true once the user grants permission) |
| ultimoBackupEm | ISO string \| null | null |
| ritmoEstudo | `'umaPorVez' \| 'equilibrado' \| 'alternar'` | `'equilibrado'` (RN77) |
| intervalosRevisaoDias | number[] | `[1, 7, 30]` (RN68) |
| metaDoMes | `{ mes: 'YYYY-MM', horas: number } \| null` | null (RN83) |
| minutosPorDia | number[7] \| null | null: no calendar. Minutes of study, Monday to Sunday (RN99) |
| ajustesDia | `{ data: 'YYYY-MM-DD', minutos: number }[]` | `[]`; one per date, in date order; 0 = day off (RN100) |
| blocoMinimoMin | number | 30; 15 to 60, in steps of 5 (RN102) |
| schemaVersion | number | 4 |

Use Dexie schema versioning (`db.version(n).stores(...).upgrade(...)`) from version 1.

## Business rules

### Goals and subjects
- **RN01:** the goal's acronym (`sigla`) is unique across the system (case-insensitive comparison) and cannot be changed after creation. Renaming a goal does not change its acronym.
- **RN02:** a subject's goal is set at creation and cannot be changed. To use the same subject under another goal, create a new subject.
- **RN03:** the subject code is `SubjectName-ACRONYM` (e.g. `Matemática-PF`). It is unique across the system; the comparison ignores case and leading/trailing spaces. Creating or renaming a subject that would produce a duplicate code is **blocked**, with a clear message. On rename, the code is recalculated and the whole history shows the new code.
- **RN04:** goals and subjects are never physically deleted, only archived (`ativo = false`), and archiving can be undone.
  - Archiving a subject automatically removes it from the plan.
  - A subject (or its goal) cannot be archived while that subject is in the active timer session.
  - Archiving a goal archives all its subjects.
  - Archived subjects cannot be used for new study sessions (timer or manual entry), but their history appears normally in the statistics.
  - Archived goals and subjects are hidden by default, with a "Mostrar arquivados" toggle.
- **RN05:** order is editable with move up/down buttons (no drag and drop in the MVP). Goals are sorted by their own order; subjects, by their order within the goal.

### Planning and calculations
- **RN06:** the plan accepts active subjects from any goal and can be changed at any time. Removing a subject from the plan deletes no records: its time stays in the history and in the monthly total, but it no longer takes part in the targets.
- **RN07:** the weight is required and decimal, from 0.1 to 100, step 0.1, default 1. Zero, negative values and empty fields are rejected; an empty field reverts to the last valid value.
- **RN08:** the monthly target is entered in hours (decimal ≥ 0.5, up to 744) and can be changed at any time without altering time already studied.
- **RN09:** per-subject target = monthly target × (weight ÷ sum of plan weights). There is no proration by remaining days: a subject added mid-month receives its full share. The monthly target is the adjusted one while the user has accepted it for that month (RN83).
- **RN10:** subject completion % = time studied this month ÷ per-subject target × 100. It can exceed 100%. It is displayed **with no decimal places** (standard rounding), with full internal precision.
- **RN11:** remaining time = target − studied. If the result is negative, display "0" and highlight the subject as "meta atingida" (target reached). The displayed value is the displayed target minus the displayed time studied, so the columns always add up; it is never below `0h01` while the target is not reached.
- **RN12:** time studied this month is the sum of `duracaoSeg` over non-deleted records whose `data` falls in the current month in the configured time zone. This includes manual entries. The month rollover happens naturally through the date filter; **there is no routine that resets data**. Plan, weights and target carry over unchanged to the next month (a target adjusted for one month, RN83, is valid only in that month). Unfinished hours never pass to the next month.
- **RN13:** if the target is empty or the plan has no subjects, the panel shows "Defina a meta mensal" or "Adicione matérias ao planejamento", and the % and remaining-time columns show "—". The timer is only available with at least one subject in the plan.
- **RN14:** all sums are done in seconds. Display: whole minutes rounded down in minute columns; hours in the `4h27` format for totals and targets.

### Timer
- **RN15:** the timer has the states **Ready → Running ⇄ Paused → Awaiting confirmation → Finished or Cancelled → Ready**. Details:
  - Starting requires a subject from the plan and an integer duration of 1 to 480 minutes.
  - No subject is preselected when the app opens. After a session, its subject stays selected until the page is reloaded.
  - Running and Paused allow "Encerrar" (end early: goes to confirmation with type `antecipado`) and "Cancelar sessão" (discards, after confirming).
  - When the planned time ends, the session goes to Awaiting confirmation with type `concluido`, and the effective time is capped at the planned time.
- **RN16:** only one session can exist at a time. While the session is Running or Paused, "Trocar matéria" moves the whole session to another subject of the plan (same requirements as starting). Time, start and planned duration do not change, and a single record is saved, under the new subject. The subject cannot be changed in Awaiting confirmation.
- **RN17:** elapsed time is always computed from the wall clock: `acumuladoSeg + (now − segmentoInicioEm)`. **Never** count ticks. The UI refreshes every 1 s.
- **RN18 (heartbeat):** while the session is Running, `ultimoHeartbeatEm` is written to IndexedDB every 5 s. Every state change is also written immediately.
- **RN19 (sleep):** if, on any tick or on the `visibilitychange` event, `now − ultimoHeartbeatEm` exceeds 30 s while the session is Running, the app treats it as sleep. It then:
  - closes the segment at `ultimoHeartbeatEm`, counting only up to that point;
  - moves the session to **Paused**, with `motivoPausaAutomatica = 'suspensao'`;
  - shows a notice: "Estudo pausado porque o computador ficou inativo".

  If the session was already paused, it stays paused.
- **RN20 (recovery):** when the app opens and a `sessaoAtiva` exists:
  - If it was Running, apply the same logic as RN19, with `motivoPausaAutomatica = 'recuperacao'`.
  - Then open the "Sessão interrompida encontrada" modal, with the subject, the counted time and the options **Continuar** (resume), **Encerrar e revisar** (end and go to confirmation with type `recuperado`) and **Descartar** (discard).
  - If the session was Awaiting confirmation, reopen the confirmation screen.
- **RN21 (confirmation):** no record is saved without clicking **Confirmar**.
  - The summary shows: subject, code, goal, date, start time, end time, time studied, planned time and end type.
  - Buttons: **Confirmar** (saves the record and moves to Finished) and **Descartar** (asks a second confirmation, discards and moves to Cancelled).
  - After "Encerrar" (types `antecipado` and `recuperado`), **Cancelar**, the "x" and Esc go back to the session as it was before the click. If it was Running, the review time also counts (RN15, RN17 and RN19 still apply); if it was Paused, it stays Paused. When the previous state is unknown (page reloaded, another tab), it goes back Paused. With type `concluido` there is no going back.
  - If the effective time is under 60 s, it says the session cannot be recorded and does not offer Confirmar; Descartar needs no second confirmation.
  - After Finished or Cancelled, `sessaoAtiva` is deleted and the timer returns to Ready.
- **RN22:** the record's date is the date of `inicioEm` in the configured time zone. A session that crosses midnight counts entirely for the start day.
- **RN23:** while a session is Running, Paused or Awaiting confirmation, the `beforeunload` event asks for exit confirmation.
- **RN24:** changing the target, the weights or the plan during a session does not affect the session.
- **RN25 (end alerts):** when the time ends, the app:
  - shows a visual highlight on screen;
  - plays the configured sound, if enabled;
  - sends a system notification, if permission was granted and the tab is in the background.

  Include 3 short royalty-free sounds in `public/sounds/`.
- **RN26:** the **Space** key pauses and resumes the session when focus is not in a text field.

### Statistics and entries
- **RN27:** a year selector lists the years that have records, plus the current year. Each year has Jan–Dec sub-tabs and an "Ano" tab; the default sub-tab is the current month.
- **RN28 (month tab):** shows the month's total study time and two tables.
  - **Table 01, History:** columns Data | Início | Término | Tempo (min) | Matéria (code) | Origem | Ações. Sorted by date and start time, newest first.
  - **Table 02, Ranking:** columns Matéria (code, with color) | Tempo total (`4h27`). Sorted from most to least time.
- **RN29 (year tab):** shows the year's total time, a list of the 12 months with each month's total, and a list of every subject studied in the year with its total, from most to least.
- **RN30 (manual entry):** the "Lançar estudo manual" button is on the Statistics tab. Fields:
  - date: required and **cannot be in the future** (in the configured time zone);
  - time: integer from 1 to 480 minutes;
  - subject: required, among **active** registered subjects from any goal, without needing to be in the plan.

  The record is saved with `origem = 'manual'`, `tipoEncerramento = 'manual'` and null `inicio`/`fim`. It counts in all statistics and on the Main tab.
- **RN31 (editing):** **manual** entries can be edited (date, time, subject, with the same validations) and deleted. **Timer** records can only be **deleted**, never edited. Every deletion asks for confirmation and is **soft** (`excluidoEm`): the record leaves all calculations and screens but stays in the database and in backups.

### Backup and restore
- **RN32 (export):** generates and downloads `study-manager-backup-YYYY-MM-DD-HHmm.json`, in this format:
  ```json
  { "app": "study-manager", "schemaVersion": 2, "exportadoEm": "ISO", "checksum": "sha256-hex", "dados": { "objetivos": [], "materias": [], "planejamento": [], "registros": [], "topicos": [], "marcacoes": [], "questoes": [], "configuracoes": {} } }
  ```
  The checksum is the SHA-256 (Web Crypto) of the serialized JSON of `dados`. `sessaoAtiva` is not included. After exporting, the app updates `ultimoBackupEm`.
- **RN33 (import), in this order:**
  1. Block the import if a session is active.
  2. Read the file and validate its structure with Zod.
  3. Verify the checksum.
  4. Reject a `schemaVersion` higher than the current one; migrate if it is lower.
  5. Validate referential integrity (every subject points to an existing goal; every record points to an existing subject; unique acronyms and codes).
  6. Show a summary (number of goals, subjects and records, and backup date).
  7. Ask for explicit confirmation ("Isto substituirá todos os dados atuais").
  8. **Automatically download a backup of the current data.**
  9. Replace everything in a single Dexie transaction. Inside it, compare the current data with what the copy of step 8 holds (the last backup date does not count): if anything changed, change nothing and ask for another copy.

  Any failure aborts the whole operation without changing current data and shows a clear message.
- **RN34 (reminder):** if there is at least one study record (deleted ones included) and `ultimoBackupEm` is null or older than 7 days, show a discreet banner at the top with a "Fazer backup agora" button.
- **RN35:** on first run, call `navigator.storage.persist()` and show in Settings whether storage is persistent.
- **RN36 (database failure):** if IndexedDB fails to open or is corrupted, show an error screen with a "Restaurar de um backup" option instead of a blank screen. Before replacing, the screen offers a copy of the old data, read without the app's schema; if it cannot be read, the user has to choose to go on without it. The backup is first written to a temporary database and read back; only if it matches is the old database deleted and written again. If it does not fit, the old one stays untouched. A database in format 1 is only converted after the user downloads a copy (RN97).

### Settings
- **RN37:** the time zone comes from a list of Brazilian time zones with friendly names: Fernando de Noronha (`America/Noronha`), Brasília (`America/Sao_Paulo`), Amazonas (`America/Manaus`) and Acre (`America/Rio_Branco`). An "Outros" option allows picking any IANA zone. Changing the zone affects display and new records; existing records keep their `data`.
- **RN38 (sound):** on/off toggle, choice among 3 sounds, volume control and a "Testar" button.
- **RN39 (notifications):** a button to request notification permission and show the current status.

## Functional requirements and acceptance criteria

- **RF01 – Goals:** create, rename, reorder, archive and unarchive.
  - *Acceptance:* creating a second "PF" acronym is blocked; the acronym field is disabled when editing; an archived goal disappears from plan selection.
- **RF02 – Subjects:** create inside a goal, edit name, description and color, reorder, archive and unarchive.
  - *Acceptance:* creating "Matemática" under PF produces `Matemática-PF`; renaming it to "Matemática Básica" also changes the code in the history; renaming to an existing code is blocked.
- **RF03 – Plan:** choose the subjects of the month in a dialog ("Escolher matérias do mês") and edit weights on the Matérias screen.
  - *Acceptance:* with a 100 h target and weights 2, 1 and 1, the targets are 50h00, 25h00 and 25h00; changing the target to 80 h recalculates instantly, without reloading the page.
- **RF04 – Panel:** one line with the current date (in the time zone), time studied this month out of the monthly target, overall %, remaining time and a "Mudar meta" button.
- **RF05 – Main table:** columns Matéria | % Concluída | Tempo estudado | Meta da matéria | Tempo restante. Weights are edited on the Matérias screen. The Matéria column shows the subject's name and, smaller, the goal's acronym; % Concluída has a progress bar in the subject's color, capped at 100%. In narrow spaces each subject becomes a block, without horizontal scrolling. Sorted by goal order, then subject order, with the subject's color dot. Time studied uses the `4h27` format. The subject of the active session is highlighted ("Estudando", "Pausado" or "A confirmar"). Each row has a ▶ button that starts the timer at once for that subject, with the minutes in the timer's field; it is disabled while a session exists or the minutes are invalid.
  - *Acceptance:* with a 20 h target and 30 h studied, the subject shows 150%.
- **RF06 – Timer:** the full flow from RN15 to RN26. An active-session indicator (subject and time) is visible in the sidebar on every screen.
  - *Acceptance:* pausing freezes the time; ending at 23 min of 60 shows 23 min in the confirmation; "Cancelar" saves nothing; closing and reopening the tab shows the recovery modal; simulating a 5-minute clock jump pauses the session counting only up to the last heartbeat.
- **RF07 – Statistics:** RN27 to RN29.
  - *Acceptance:* records from January 2026 and January 2027 appear under different years; the ranking sums correctly and separates `Matemática-PF` from `Matemática-CF`.
- **RF08 – Manual entries and editing:** RN30 and RN31.
  - *Acceptance:* a future date is rejected; a timer record shows no edit option; a deleted record disappears from the totals but remains in the backup.
- **RF09 – Backup:** RN32 to RN36.
  - *Acceptance:* exporting then importing reproduces the data exactly; a file with 1 byte changed is rejected by the checksum; a rejected import changes nothing.
- **RF10 – Settings:** RN37 to RN39.

## Non-functional requirements

- **Platform:** desktop first (1280 px and up), using the horizontal space: fixed sidebar and wide tables. The layout is responsive down to 360 px, with a bottom navigation bar and horizontally scrolling tables, with no dedicated mobile polish in the MVP.
- **Browsers:** current versions of Chrome, Edge and Firefox. Safari where possible.
- **Offline:** 100% functional without internet after the first load. Installable as a PWA.
- **Performance:** initial load under 2 s; smooth screens with 20,000 records (calculations with `useMemo` and indexed queries).
- **Accessibility:** full keyboard navigation, visible focus, labels on every field, AA contrast in both themes.
- **Language:** Brazilian Portuguese, with numbers formatted as `1.234,5`.
- **Error handling:** friendly messages, no stack traces for the user; detailed errors only in the `console` in development mode.
- **Privacy:** no data leaves the device. No analytics, no trackers, no network calls other than loading the app itself. **Exception (Phase 7):** the optional Google Drive backup, which only runs after the user connects their own Google account (see "Phase 7 addendum").

## Interface

All UI text in Brazilian Portuguese.

- **Layout:** sidebar with Hoje, Calendário, Matérias, Estatísticas and Configurações, plus the active-session indicator. On screens under 1024 px, a fixed bottom bar with the first four and a Configurações button in the header. Header with the backup reminder when applicable. Light and dark themes follow the system, with a manual toggle.
- **Hoje (Today), `/`:** month summary in one line; "Estudo de hoje" (RN105); timer card (subject select, minutes, Iniciar, Pausar/Continuar, Encerrar and Cancelar, with the time prominently displayed and a progress bar), shown first while there is a session; subject list with ▶. A new user sees the first-steps guide (RN106).
- **Calendário (Calendar), `/calendario`:** RN99 to RN104.
- **Matérias (Subjects), `/materias`:** goals (name, acronym, exam date, actions), the subjects of each one (color, name, weight when in the plan, share of topics seen, actions) and, inside each subject, its topics. Buttons to import an exam, create a goal and choose the subjects of the month, plus the "Mostrar arquivados" toggle. The old addresses (`/plano`, `/topicos`, `/cadastro`) lead to the new screens.
- **Estatísticas (Statistics):** year selector, Jan–Dec and Ano tabs, total at the top, Table 01 and Table 02 side by side on desktop, and the "Lançar estudo manual" button.
- **Configurações (Settings):** sections for time zone, sound, notifications, storage (persistence status) and backup (export and import).
- **Visual style:** clean and neutral (shadcn default), indigo accent color, comfortable buttons and click targets, and each subject's color used for identification.

## Security

- The app has no login and no server, so there are no secrets or sensitive environment variables. Do not create a `.env` with real data.
- Validate every form input and **every imported file** with Zod. Treat backups as untrusted data.
- Never use `dangerouslySetInnerHTML` or `eval`. User text is rendered as plain text only.
- Include a restrictive Content-Security-Policy via `<meta>` (`default-src 'self'`, no external scripts).
- Pin dependency versions and run `npm audit` in CI. No external CDNs; everything is bundled at build time.
- **Single exception (Phase 7):** the Google Identity Services script `https://accounts.google.com/gsi/client`. Google only supports loading it from that URL ("self-hosting or bundling an offline copy of the script is not supported"), so it cannot be bundled. It is allowed in the CSP only when `VITE_GOOGLE_CLIENT_ID` is set at build time, and loaded only on demand (RN41). No other external script is allowed. The code that uses it (`DestinoGoogle`) is imported dynamically and only with the client ID: without it, nothing from Google is in the build (checked by `npm run verificar:dist-google`, which also checks the CSP with and without the variable).
- Never log the content of user data.

## Environment variables

- `VITE_BASE_PATH`: deploy base path (e.g. `/study-manager/` on GitHub Pages; `/` locally). Ship a `.env.example` with this value.
- `VITE_GOOGLE_CLIENT_ID` (Phase 7, optional): OAuth client ID of type "Web application". It is public by nature (it is sent to the browser in every authorization request), so in CI it is a repository **variable**, not a secret. When it is missing, the Google Drive backup does not exist in the build.

## Implementation plan

Build **one phase at a time**. At the end of each phase, run lint, tests and build, show the results (in Portuguese) and **wait for my confirmation** before moving on.

### Phase 1 – Foundation
- Vite + React + strict TS project, Tailwind, shadcn/ui, ESLint and Prettier, React Router with the 4 routes, sidebar layout, light and dark themes.
- Dexie schema version 1 with all tables, creation of the default `configuracoes` row and `navigator.storage.persist()`.
- PWA (manifest, icons, service worker, offline).
- GitHub Actions workflow: lint, tests and build on every push; deploy to GitHub Pages from `main`.
- *Acceptance:* the app opens, navigates between the empty screens, works offline after the first visit and is installable.

### Phase 2 – Registration
- RF01 and RF02, with `domain/codigo.ts` (code generation and uniqueness check) covered by tests.
- *Acceptance:* the acceptance criteria of RF01 and RF02.

### Phase 3 – Planning and Main tab
- `domain/calculos.ts` (targets, %, remaining time, monthly totals) and `domain/tempo.ts` (current month and date in the time zone, `4h27` formatting), with extensive tests: month rollover, different time zones, empty target, empty plan, % above 100.
- RF03, RF04 and RF05.
- *Acceptance:* the criteria of RF03 and RF05, using test records inserted by a development-only seed script.

### Phase 4 – Timer
- `domain/cronometro.ts` as a pure state machine (state + event + now → new state), with tests for every transition, the heartbeat, sleep, recovery and the time cap.
- Dexie integration, the timer card UI, the confirmation modal, the recovery modal, `beforeunload`, sound, notification and keyboard shortcut.
- *Acceptance:* the criteria of RF06.

### Phase 5 – Statistics
- RF07 and RF08: year selector, tabs, tables, yearly view, manual entry, editing and soft deletion.
- *Acceptance:* the criteria of RF07 and RF08.

### Phase 6 – Backup, settings and polish
- `domain/backup.ts` (serialization, checksum, validation, migration) with tests. RF09 and RF10. Backup reminder. Database failure screen.
- Playwright E2E tests of the flows: register → plan → time a session → confirm → see it in the statistics; session recovery; backup and restore.
- Accessibility and responsiveness review, and the final README.
- *Acceptance:* the criteria of RF09 and the full Definition of done.

### Phase 7 – Google Drive backup
- RF11 and RN40–RN53, as described in "Phase 7 addendum" below.
- *Acceptance:* the criteria of RF11.

### Phase 10 – Study tracking
- RF13 to RF18 and RN62–RN107, as described in "Phase 10 addendum" below, in two deliveries, each with its own pull request.
- *Acceptance:* the criteria of RF13 to RF18.

### Phase 11 – Registration from the exam notice
- RF19 and RN108–RN114, as described in "Phase 11 addendum" below. Stage 1 only: comparing a rectified notice (RN92, RN94 and RN95) and the optional questionnaire come later, each with its own approval.
- *Acceptance:* the criteria of RF19.

### Phase 9 – Joining the data of two devices
- RF12 and RN54–RN61, as described in "Phase 9 addendum" below.
- *Acceptance:* the criteria of RF12.

## Phase 7 addendum: automatic backup to Google Drive

Added after the MVP, at the user's request. It does **not** change the manual file backup (RN32–RN36), which keeps working exactly as before.

**What it is:** besides the file backup, the app sends automatic copies of the data to a folder in the user's own Google Drive, and can restore from them. The app stays **local-first**: Drive is only a backup destination. There is **no sync**: nothing is read from Drive except when the user restores a backup or joins the data of another device (Phase 9 addendum). The "Cloud sync with login" item in "Later" remains out of scope.

**Opt-in:** nothing is sent to Google until the user clicks "Conectar" in Settings.

### Cloud state database
The Drive state lives in a **separate Dexie database**, `study-manager-nuvem`, version 1. The main database (`study-manager`) is **not** changed and keeps its version, so an older app version can still open it (RN36).

Table `estado` (at most one row, `id = 'drive'`):

| Field | Type | Rule |
|---|---|---|
| id | `'drive'` | |
| conectado | boolean | `true` after a successful "Conectar"; `false` after "Desconectar" |
| email | string \| null | Connected account, from the Drive API; shown in Settings and used as `login_hint` |
| pastaId | string \| null | ID of the "Study Manager" folder created by the app |
| ultimoEnvioEm | ISO string \| null | Last **successful** upload |
| ultimoGatilhoEm | ISO string \| null | Last upload trigger (RN43). An upload that started before it does not set `situacao = 'ok'` (the data sent may be outdated) |
| situacao | `'ok' \| 'pendente' \| 'erro'` | Current state |
| mensagemErro | string \| null | User-facing message (Portuguese, no technical details) when `situacao = 'erro'` |
| motivoErro | `'suspenso' \| 'falha'` \| null | `'suspenso'`: automatic upload suspended by RN45; `'falha'`: any other error. Null unless `situacao = 'erro'` |
| registrosUltimoEnvio | number \| null | Total number of records (including soft-deleted) in the last successful upload, or in the last restored backup (RN45) |
| aparelhoId | UUID \| null | This device's identifier (RN60), created on the first connection or upload. Survives "Desconectar". A row written before Phase 9 does not have it (read as null) |
| nomeAparelho | string \| null | Name given by the user, up to 30 chars (RN60). Survives "Desconectar" |

This database is **not** part of the backup file, survives a restore (RN33) and is only cleared by "Desconectar" (except the device identification, RN60). The access token is **never** stored in it (RN41).

### Rules
- **RN40 (availability):** the feature exists only when `VITE_GOOGLE_CLIENT_ID` is set at build time. Without it, the Settings section, the indicator (RN49) and the Google CSP entries (RN51) do not exist, and the app works exactly as before.
- **RN41 (authorization):**
  - Google Identity Services (GIS) **token model**, entirely in the browser: no backend, no client secret, no refresh token. The **only** scope is `https://www.googleapis.com/auth/drive.file` (the app only sees the files and folders it created).
  - The GIS script is loaded **only** when the client ID is present **and** (1) the Google Drive section of Settings is shown, or (2) at app start, if the cloud state is `conectado`. It is never loaded without the client ID, in unit tests or in the E2E build. It is loaded once; a failed load (no internet, blocker) is retried on the next occasion.
  - Right after loading, the token client (`initTokenClient`) is created, so `requestAccessToken` can be called synchronously in the click. (Loading the script only on the click would put the request outside the user gesture, and Firefox would block the popup.) If the click happens before the script has loaded, the request resolves as failed (the backup stays `pendente`) and **no popup opens later**.
  - The access token lives **only in memory**, per tab. It is never written to `localStorage`, IndexedDB, logs or the URL. After a reload, a new tab or expiry (about 1 h, per `expires_in`, with a safety margin), there is no token.
  - A new token is requested with `requestAccessToken({ prompt: '', login_hint: email })` (`prompt: ''`: consent only the first time). "Conectar" uses `prompt: 'select_account'` without `login_hint`, so the user picks the account. Since browsers only allow popups right after a click, it is called **synchronously inside the click handler**, before any `await`.
  - **Contract of the token request (tested):** it never rejects. Popup blocked (`popup_failed_to_open`), closed (`popup_closed`), OAuth error, token without the `drive.file` scope, an exception from GIS, the script not loaded yet, or no answer within 2 minutes all resolve as failed and only leave the backup as `pendente`. A token that arrives after the time limit is still used. A second click while a request is in progress reuses it and does not open a second popup.
  - The token is treated as expired 1 minute before `expires_in`; expiry is notified (for the RN49 indicator). A 401 from the API forgets the token.
  - Revocation ("Desconectar") calls `google.accounts.oauth2.revoke` and forgets the token at once; if revocation fails or takes more than 10 s, disconnection goes on anyway.
- **RN42 (local action never waits):** confirming a timer session and saving, editing or deleting a manual entry always happen locally, whatever happens with Google. The token request runs **in parallel** with the local action, and no failure from Google (popup, network, API) blocks, delays or undoes it.
- **RN43 (when to upload):**
  - Triggers: Confirmar of a timer session (RN21), whether the review came from the end of the time, from "Encerrar" or from the recovery of an interrupted session; saving or editing a manual entry (RN30, RN31); deleting **any** record, manual or from the timer (RN31), because the deletion changes the backup data; the "Fazer backup agora" button of the Google Drive section; a successful "Conectar". Only while `conectado`. Marking theory or a review, saving question results and importing an exam file are also triggers (Phase 10). Other changes to registration, planning and settings are not triggers: they go up with the next upload.
  - The token request of a trigger happens synchronously in the click or submit handler (button click, Enter in a form field), before any `await`. The trigger is only registered if the local action succeeds; if it fails, the error shows as before and nothing is scheduled. A double click on Confirmar saves one record and opens one popup.
  - If the feature is available but the cloud code is still loading (dynamic import), the trigger is not lost: `pendente` is written directly to the cloud database (no change if disconnected).
  - **"Conectar" uploads at once** (no 5 s wait), right after reading the reference from Drive (RN45). It is an automatic upload, so RN45 applies to it.
  - On each trigger, `situacao = 'pendente'` is written to the cloud database **immediately**, so a pending upload is still visible if the tab closes before the upload.
  - Automatic triggers are **grouped**: the upload happens 5 s after the last trigger. "Fazer backup agora" uploads at once.
  - Uploads from several tabs are serialized by a Web Lock (`study-manager:nuvem`).
  - No token: stays `pendente` and shows the indicator (RN49). Offline: stays `pendente` and retries when the `online` event fires, if the tab still has a valid token. API failure: `situacao = 'erro'` (`motivoErro = 'falha'`) with a friendly message.
  - Errors from the Drive API are mapped as: network failure → offline (`pendente`); HTTP 401 → no token (`pendente`, token forgotten); anything else (403 quota, 404, 5xx, invalid response) → `falha`.
  - When a token arrives or the connection comes back, the app retries a pending upload **and** an upload in `erro` with `motivoErro = 'falha'`. The suspension (`motivoErro = 'suspenso'`) only ends through the RN45 rules.
  - Success: `situacao = 'ok'`, `ultimoEnvioEm` and `registrosUltimoEnvio` updated.
- **RN44 (content):** the uploaded content is produced by the same `gerarBackup` as the manual export: exactly the RN32 format (with checksum), validated before leaving. If validation fails, nothing is uploaded and `situacao = 'erro'`. Uploading to Drive does **not** change `configuracoes.ultimoBackupEm` locally (the file itself carries `ultimoBackupEm = exportadoEm`, as in RN32).
- **RN45 (protection against overwriting a good backup):** since records are only soft-deleted, the total number of records (including soft-deleted) does not decrease in normal use.
  - Before each **automatic** upload, if the current total is **lower** than `registrosUltimoEnvio`, nothing is sent and `situacao = 'erro'` with the message: "Os dados deste navegador têm menos registros que o último backup no Drive. O envio automático foi suspenso para não sobrescrever o backup."
  - In that case, "Fazer backup agora" asks for explicit confirmation before uploading.
  - While suspended, the Settings section also suggests restoring from Drive ("Se este navegador é novo ou está sem os seus dados, restaure um backup do Google Drive."), next to "Restaurar do Google Drive". Typical case: connecting from a new, still empty browser, whose total is lower than the reference read from Drive, so the first upload is suspended.
  - The suspension is stored as `situacao = 'erro'` with `motivoErro = 'suspenso'`, and is shown in the header (RN53).
  - **Reference read from Drive:** when connecting with no local reference (`registrosUltimoEnvio = null`: first connection, or after "Desconectar"), after finding the folder the app reads the number of records stored in the `appProperties` of the **most recent** backup (by Google's `modifiedTime`, never by the day in the file) **of this device** in the folder (or, if it has none, of the most recent backup of all) and uses it as `registrosUltimoEnvio`. It is untrusted data, validated with Zod; if it is missing or invalid, there is no reference. This is safe because the reference can only block automatic uploads, never allow them. Renewing the token ("Reconectar Google Drive", RN49) does **not** read it again, so a deliberate restore of an older backup (below) is not blocked afterwards.
  - With no reference there is no comparison.
  - After any successful restore (from a file, from Drive or from the database failure screen), and **only when the feature is available** (`VITE_GOOGLE_CLIENT_ID`; without it the cloud database is never created), `registrosUltimoEnvio` becomes the total of the restored data. If connected, `situacao` becomes `'pendente'` (the restored data is not on Drive yet) and any error, including the suspension, is cleared.
- **RN46 (files and retention):**
  - Folder "Study Manager" in the root of the user's Drive, created by the app and marked with `appProperties`. It is found by `pastaId`; if it no longer exists or is in the trash, it is searched by its mark and, if not found, created again.
  - **One file per day and per device (RN61):** `study-manager-backup-YYYY-MM-DD-<device>.json`, with the day in the configured time zone at upload time. Later uploads on the same day **overwrite** this device's file of that day. Files are marked with `appProperties` (app mark, day and a summary: export time and number of goals, subjects and records).
  - **Retention:** the 30 most recent days of **this device** are kept, in the order Google saved them, so a file dated in the future by a wrong clock never takes the place of a recent one. Its older files are moved to the **trash** (`trashed: true`), never deleted permanently. Files not created by the app are never touched. A failure while moving a file to the trash does not change the result of the upload; the cleanup is tried again on the next upload.
- **RN47 (restore from Drive):**
  - "Restaurar do Google Drive" lists the app's backups in the folder, newest first, with date/time (Google's) and the summary from `appProperties`. If the export time (device clock) is more than one hour after Google's, the item warns that the device's date was ahead. That summary is untrusted data: it is validated before display and shown only as information.
  - The chosen file is downloaded (size ≤ 50 MB, checked from the metadata before downloading and again on the text) and goes through **exactly** the RN33 flow: blocked with an active session, `validarArquivoBackup`, summary computed from the validated file, confirmation, copy of the current data, replacement in one transaction, "Recarregar" and the notice to the other tabs. The restore from a file and from Drive share the same code (`useRestauracao` and `DialogoRestauracao`); only the reading of the text differs. No shortcut skips validation or the copy.
  - The button is shown while connected; with the upload suspended (RN45, RN53), it sits right below the suggestion to restore. The list and the download request the token synchronously in the click, like the other clicks. An empty list has its own message.
  - The confirmation of a restore from Drive also says that, with Drive connected, the next upload will replace today's backup of this device on Drive with the restored data (the copy of the current data is still downloaded).
  - Errors (no token or popup refused, network, file too large, invalid file, wrong checksum, newer version) show friendly messages in Portuguese, with no technical details, and the current data stays untouched.
- **RN48 (Settings):** a "Google Drive" section with:
  - "Conectar" / "Desconectar"; connected e-mail; date/time of the last successful upload; state (ok / pendente / erro, with the message); "Fazer backup agora"; "Restaurar do Google Drive".
  - "Desconectar" revokes the token (when the tab has one), clears the cloud database (except the device identification, RN60) and **deletes nothing in Drive**. The screen says so explicitly.
- **RN49 (indicator):** while `conectado` and `pendente` with no valid token in the tab, a discreet header indicator "Reconectar Google Drive" is shown. Clicking it requests the token (it is a click, so the popup is allowed) and uploads.
- **RN50 (reminder):** RN34 now uses the most recent of `configuracoes.ultimoBackupEm` and `ultimoEnvioEm`. The reminder's "Fazer backup agora" keeps downloading the file only.
- **RN51 (security):**
  - CSP entries are added **only** when `VITE_GOOGLE_CLIENT_ID` is set at build time: `script-src https://accounts.google.com/gsi/client` (the GIS library, that single file); `connect-src https://accounts.google.com/gsi/` (GIS internal calls, as recommended by Google) and `https://www.googleapis.com` (Drive API: metadata, upload, download); `connect-src https://oauth2.googleapis.com/revoke` (that exact path only: the token revocation in "Desconectar", a POST made by GIS; added in Phase 8, step 3, after the real test showed it blocked). Any other entry (e.g. `frame-src`) is added only if a real test proves it necessary, with the reason recorded. **Real test (Phase 7, step 10):** with the production build and the real Google (Chrome), connecting, the automatic upload after a manual entry and the restore from Drive produced **no CSP violation**, so the list above is final. Not verified under the CSP: the revocation in "Desconectar" (if it is ever blocked, disconnection still goes on, RN41, and access can be removed at myaccount.google.com/permissions).
  - Never log the token or backup content.
  - Every API response is untrusted data: validated with Zod before use.
  - Error messages in Portuguese, with no technical details (detailed errors only in the console in development mode).
- **RN52 (testability):** Drive access lives behind an interface (`DestinoBackupNuvem`) with a real implementation (GIS + Drive REST API through `fetch`) and a fake one (in memory). Unit and E2E tests use only the fake one or fake `fetch`/`google` objects; **no test reaches Google**. The fake implementation never reaches the production `dist/`.
- **RN53 (suspension indicator):** while `motivoErro = 'suspenso'`, the header shows a discreet indicator "Backup no Drive suspenso", in the same style as RN49, linking to the Google Drive section in Settings. It takes precedence over the RN49 indicator (reconnecting would not resume the upload). Other errors (`motivoErro = 'falha'`) are shown only in Settings: the next trigger tries again.

### Manual test with the real Google (Phase 7, step 10)
- **Done** (Chrome; dev server on 5173 without CSP, and production build on 4173 with CSP): GIS loaded only when Settings was opened; connect and immediate first upload (resumable upload, `Location` read); file in the "Study Manager" folder identical to an export of the app data (checksum valid, same counts as the Drive summary); upload after confirming a timer session, overwriting the day's file (new version in Drive); one upload per manual entry, edit and delete with the token valid and no popup; after a page reload, the token is requested again in the click (the popup flashes and closes) and the upload goes out; in the production build, an empty browser connected, saw the suspension, restored from Drive and uploaded again.
- **Left out by decision, covered by automated tests:** blocked popup and "Reconectar" (6b); 401 after revoking access (6c); popup closed by hand (6d); empty browser in a private window (8); "Desconectar" (9); Firefox (11).
- **Observed:** GIS logs "Cross-Origin-Opener-Policy policy would block the window.closed call" in the console when the popup opens. It comes from Google's script and did not affect the flow (the `popup_closed` callback was received when the consent was refused).

### Manual test with the real Google: revocation under the CSP (Phase 8, step 3)
- **Environment:** Chrome; `vite preview` of the production build with the GitHub Pages base path (`/study-manager/`) and the same CSP as Pages, on port 4173.
- **First run:** "Desconectar" was blocked: the GIS `POST https://oauth2.googleapis.com/revoke` (xhr) showed `(blocked:csp)` and the console reported a `connect-src` violation; the app still disconnected locally (RN41), but Google access stayed active. Fix: that exact path (not the whole domain) was added to `connect-src`, only when `VITE_GOOGLE_CLIENT_ID` is set.
- **Second run (new build):** "Desconectar" with confirmation sent the revoke `POST` with status **200**, no CSP violation, and the app returned to the disconnected state. Right after it, the app was still listed at myaccount.google.com/connections: Google may take a while to remove it from that list; if it persists, the user removes it by hand there.
- **Observed:** on "Conectar", only the known COOP warnings ("Cross-Origin-Opener-Policy policy would block the window.closed call") from the GIS `requestAccessToken`: Google's noise, not a CSP violation.

### RF11 – Google Drive backup
- RN40 to RN53.
- *Acceptance:* without `VITE_GOOGLE_CLIENT_ID` nothing changes; confirming a session works normally with the popup blocked, closed or unanswered, leaving the backup `pendente`; several triggers within 5 s produce one upload; a pending state written before closing the tab is shown after reopening; fewer records than the last upload suspends automatic uploads and shows "Backup no Drive suspenso" in the header; connecting reads the reference count from the most recent backup in Drive; a 31st day moves the oldest file to the trash; restoring from Drive goes through validation and the copy of current data; "Desconectar" deletes nothing in Drive.

## Phase 9 addendum: joining the data of two devices

Added at the user's request (plan approved on 2026-12-24). **Problem:** with one file per day shared by all devices, and a restore that replaces everything, records entered on only one device could be lost. **Solution:** each device has its own file on Drive, and **"Juntar"** adds the records of another device to this one.

It is still **not** sync: joining happens only when the user asks and confirms, and changes only the current device. Older backups can be restored and joined. Topics, marks and questions are joined by RN98.

### Rules
- **RN54 (Juntar):**
  - Sources: Google Drive ("Juntar com outro aparelho", which lists the most recent backup of each **other** device; backups from before Phase 9 count as one unidentified device) and a backup file ("Juntar com um backup"). "Restaurar" keeps replacing everything.
  - Same flow as the restore (RN33, RN47): blocked with an active timer session, full validation of the file, preview, copy of the current data, explicit confirmation. The preview shows what changes **on this device**: new, deleted and changed records, new and changed goals and subjects, unified entries, and whether the plan or the monthly target comes from the backup. If nothing changes, the app says so and there is nothing to confirm.
  - After success the app tells the user to join on the other device too, so both become equal. No reload is needed.
- **RN55 (records):** the result has every record of both sides, by `id`. Joining never loses a record. A record soft-deleted on either side is deleted in the result, **even if it was edited later** on the other side.
- **RN56 (edits):** for the same `id` on both sides, the whole row with the latest `atualizadoEm` wins (records, subjects and goals). With equal instants, the choice is deterministic, so both devices choose the same row. The comparison uses each device's clock.
- **RN57 (created on both devices):**
  - Goals with the same acronym and different `id`s become one, and so do subjects with the same code: the row created first stays as it is, and the subjects, records and plan items of the other point to it.
  - Goals and subjects keep the ids of the entries they absorbed (`idsEquivalentes`, format 4), as topics do (RN93). Joining again follows those ids before comparing acronym or code, so renaming a unified subject does not bring the old one back. If both were in the plan, one item stays.
  - Otherwise, subjects are only unified when each `id` exists on just one of the sides. If either side knows both, they are different subjects that ended up with the same code: nothing is changed and the message says which subject to rename.
  - Equal `ordem` values are separated, so "subir/descer" keeps working.
- **RN58 (plan and settings):** the plan and the monthly target of this device stay; if empty, they come from the backup. All other settings are always this device's. If a goal ends up archived, its subjects are archived too, and archived subjects leave the plan (RN04).
- **RN59 (writing):** one transaction, which checks the timer session, **re-reads** the current data, joins, validates the result with the same rules as a backup file and only then writes. Any failure changes nothing. The mandatory copy is named `study-manager-antes-da-juncao-YYYY-MM-DD-HHmm.json`. Afterwards, as in a restore (RN45), the reference becomes the new total, the suspension is cleared and the upload becomes `pendente`; if the tab has a token, it is sent at once.
- **RN60 (device):** a random `aparelhoId` identifies this browser on Drive. The user can name it in the Google Drive section ("Nome deste aparelho", up to 30 characters); the name goes to Drive with the next upload. Both survive "Desconectar".
- **RN61 (one file per device):**
  - Files carry `aparelho` and `nomeAparelho` in `appProperties`, with the mark `backupAparelho` instead of `backup`. An older version of the app does not see them, so it cannot overwrite them.
  - A device only overwrites and only trashes **its own** files. Files of other devices, and those from before Phase 9, are never changed.

**Known limits:** the app does not warn that the other device has new data; the same study entered by hand on both devices counts twice; a wrong clock can make the wrong edit win (no record is lost).

### RF12 – Joining two devices
- RN54 to RN61.
- *Acceptance:* studying on A and on B and joining on both leaves the same records and totals on both; joining the same backup again changes nothing; a record deleted on one device does not come back; an upload from one device never changes the other's file; any failure leaves the data as it was; backups from before Phase 9 can be restored and joined.

## Phase 10 addendum: study tracking

Plan approved by the user on 2026-12-25. The app follows the topics of any exam (or study with no open exam), with a weekly plan that adapts itself, reviews and question results. Nothing about a specific exam is fixed in the code. The monthly target, the weights, the main table and the study records do not change.

**Delivery 1:** format 2, exam data, topics (create, paste, import), reviews, weekly plan with the three paces and "O que estudar agora". **Delivery 2:** questions, topic matching between exam files, projection, final stretch, proportional target and questionnaire.

### Data (format 2)
`objetivos` gains `dataProva` (`YYYY-MM-DD` \| null), `descontoPorErro` (0 to 1, up to 4 decimals \| null) and `semanasRetaFinal` (integer 1–52 \| null; requires `dataProva`). `materias` gains `bloco` (up to 120 chars \| null). New tables:

| Table | Fields |
|---|---|
| `topicos` | id, materiaId (FK), titulo (1–500), codigo (up to 30 \| null), prioridade (`alta`, `media`, `baixa` \| null), ordem, ativo, idsEquivalentes (other ids of the same topic), criadoEm, atualizadoEm |
| `marcacoes` | id, topicoId (FK), tipo (`teoria`, `revisao`), data, excluidoEm, criadoEm, atualizadoEm |
| `questoes` | id, materiaId (FK), topicoId (FK \| null, same subject), data, certas, erradas, emBranco, excluidoEm, criadoEm, atualizadoEm |

Marks are a separate table so that editing a topic on one device never discards the theory marked on the other.

### Exam data
- **RN62:** exam date, wrong-answer discount and final stretch belong to the goal and are optional. Without a discount, 0 is used and the screen says so.
- **RN63:** when the exam date has passed, the app suggests updating it or removing the subjects from the plan. Nothing is archived automatically.

### Topics
- **RN64:** topics are created one by one or by pasting a list (one per line). Empty lines and titles repeated in the subject are skipped, with a notice. Titles are compared ignoring case, accents and punctuation. Topics are archived, never deleted.
- **RN65:** priority is only a label; the study order is the order of the topics.
- **RN66:** theory is marked with a date (today by default, never in the future), and can be corrected or undone. The "seen" percentage is the share of active topics with theory marked.
- **RN67:** study records keep only the subject, not the topic.

### Reviews
- **RN68:** default intervals 1, 7 and 30 days, editable (1 to 10 increasing integers, up to 365). The first review counts from the theory; each next one counts from the previous review done, plus the difference between the intervals. The next date is always computed, never stored.
- **RN69:** a topic counts at most one review per day, always after the day of the theory.
- **RN70:** "Revisões de hoje" lists due and overdue reviews, oldest first, only for subjects in the plan; the others appear as a count.

### Weekly plan and pace
- **RN71:** weeks run Monday to Sunday in the configured time zone. A week that crosses two months has two parts, each using the target of its own month.
- **RN72 (quota):** remaining time of the subject at the start of the part × (days of the part ÷ days left in the month at the start of the part). With study hours defined (RN99), each day weighs its study minutes instead of 1. For goals with the exam in that month, days count only up to the day before the exam. Only plan subjects have quotas. Quotas are never stored.
- **RN73:** what was studied beyond or below the quota is absorbed in the next week. Changing target, weights, plan or pace recalculates at once.
- **RN74 (`umaPorVez`):** the week's total (sum of the RN72 quotas) goes to the first subject in the queue until its monthly target is complete; the rest goes to the next. Queue, computed at the start of the part: subjects started in the month and not completed, highest share of the monthly target first; then highest weight and table order.
- **RN75 (`equilibrado`, default):** every subject keeps its RN72 quota. Order: lowest share of the quota done first.
- **RN76 (`alternar`):** same quotas. Order: among pending quotas, longest time without study (whole history) first.
- **RN77:** the pace is one setting for the whole app, included in the backup. The screen explains that "one at a time" is about the monthly target.

### What to study now
- **RN78:** first, subjects with a due review (oldest first), even without a quota; then the order of the pace. Ties: highest weight, then table order. Each subject appears once, with the reason and the topic, if any. With every quota done, it suggests getting ahead on what is left in the month.
- **RN79:** "Começar", in a suggestion, does the same as the ▶ of the list, with the same blocks. The timer still opens with no subject selected. Next to it, the topic can be marked as seen or reviewed.
- **RN80:** without a monthly target only reviews are suggested, with the notice to define the target.

### Study calendar and simplification
Approved by the user on 2026-12-25, in the same pull request as delivery 1. The calendar is optional and always computed: only the hours and the adjusted days are stored.

- **RN99 (hours):** the user states the hours of each weekday, once (0 to 24 h, stored in minutes; at least one day above zero). Without them there is no calendar and "Estudo de hoje" suggests by RN78. They can be removed at any time.
- **RN100 (adjusted day):** any day from today on can have its own hours or be a day off (0), and can go back to the standard. A day off gets no plan, but studying on it is allowed and counts normally. After marking it, the window stays open with "Desfazer folga", which is also there whenever that day is opened.
- **RN101 (distribution):** from today to the end of the next month, day by day: first the reviews due up to that day (oldest first, 20 minutes each), then the subjects, chosen by the pace, up to the hours of the day, following the quota of the week (RN72), which may be exceeded to complete the minimum time of RN102. Today, what was already studied is subtracted from the hours. Reviews that do not fit go to the following day with hours. Only the next review of each topic is known. A subject gets nothing from the exam day on.
- **RN102 (blocks):** the day is divided in blocks of up to 1 h, multiples of 5 minutes. No subject gets less than the minimum time (30 minutes; the user can choose 15 to 60) on a day: with little time, the day gets few subjects and the others come on the following days, the least advanced in the month first when tied in "Equilibrado". What a subject lacks in the month and is under the minimum joins another block or is planned with the minimum. Exceptions: a review (20 minutes); a day whose hours are under the minimum, which gets one subject; and a small leftover of the day, which continues a subject already on it or, if none still has target, is left free. Blocks of the same subject on a day are shown together. With "Uma matéria por vez" the same subject may fill the day.
- **RN103 (readjustment):** recomputed on every study, mark, setting and day change. What was not studied goes to the next days, without exceeding their hours. The next month starts from its own full target: nothing is carried over. When 1 h or more of the month does not fit, the screen says how many hours are left out and suggests more hours or a lower target.
- **RN104 (display):** opens on the week, with a button for the month. Past days show what was actually studied; today shows what was studied and what is left. Studied and planned are told apart by shape, not only by color (filled mark with ✓ and highlighted background; empty mark), with a legend. Tapping a day shows its details and allows adjusting its hours. Future days show only subjects and reviews: the app does not know how long a topic takes.
- **RN105 (today):** with a calendar, "Estudo de hoje" lists the plan of today, each item with "Começar", which starts the timer with the planned minutes. When today's plan is done it says so and offers to get ahead. On a day off it says so and still offers suggestions.
- **RN106 (first steps):** without any subject, Hoje shows a guide: (1) import an exam or type goal, acronym and subjects, one per line, which enter the plan; (2) hours of each weekday (optional) and monthly target, suggested from the hours (hours of a week × 52 ÷ 12, rounded down); (3) done. A user with subjects and no target sees step 2.
- **RN107:** creating a subject offers "Estudar neste mês", on by default, which puts it in the plan with weight 1.

### Projection, final stretch and proportional target (delivery 2)
- **RN81:** only for goals with a future exam date. Simulates the weeks up to the day before the exam, assuming quotas are met, with the current target, weights and pace. Unseen topics are spread in order, in proportion to the hours of each week. Subjects outside the plan are shown with no hours.
- **RN82:** with the final stretch on, new topics are only spread up to its start; after it, suggestions become "revisão e questões" and the number of unseen topics is shown.
- **RN83:** in the exam month the app suggests target × (days up to the day before the exam ÷ days of the month), rounded to 0.5 h. If accepted, it is valid only in that month. Editing the target in that month changes only that month's value.
- **RN84:** no reduction is suggested if any plan subject has no exam in that month. When the suggestion applies, the projection uses the proportional target in the exam month.

### Questionnaire (delivery 2)
- **RN85:** optional, in Settings, with a dismissible invitation. Answers are not stored. Each answer votes for a pace; the most voted is suggested and a tie gives `equilibrado`. Q1: advance in one → `umaPorVez`, see several → `alternar`. Q2: one → `umaPorVez`, two or three → `equilibrado`, more → `alternar`. Q3: improves → `umaPorVez`, same → `equilibrado`, drops → `alternar`. It is a preference, never presented as a diagnosis.

### Questions (delivery 2)
- **RN86:** date (not in the future), subject, optional topic, right, wrong and blank (integers 0–1000, at least one question). Editable, soft delete.
- **RN87:** score = right − discount × wrong; percentage = score ÷ total, which may be negative.
- **RN88:** results by subject and topic over the whole period, weakest first; subjects without questions last.

### Exam file
JSON: `app: 'study-manager'`, `tipo: 'edital'`, `versao: 1`, `objetivo` (nome, sigla, dataProva?, descontoPorErro?) and `materias[]` (nome, descricao?, bloco?, questoes?, peso?, `topicos[]` with id, codigo?, titulo, prioridade?, equivaleA?). Optional fields accept null or absence. Limits: 5 MB, 100 subjects, 5,000 topics; unknown or invalid fields reject the whole file, saying where. The order in the file is the study order.
- **RN89:** a preview shows what will be created, linked, changed and archived. Nothing is written before confirmation. If the goal already has topics, a copy of the data is required first.
- **RN90:** the goal is found by its acronym; another existing goal may be chosen to receive the file, keeping its acronym (delivery 2). An archived goal must be unarchived first. Date and discount of the file are changes to accept; an absent field erases nothing.
- **RN91:** subjects are found by code. The others are linked by hand to an existing subject, which receives the new name, or created. An existing description is kept. The checkbox "Estudar as matérias novas neste mês", on by default, puts the new subjects in the plan with weight 1.
- **RN92 (delivery 2):** the same `id` links directly; `equivaleA` and equal titles are proposals; the rest is linked by hand. A linked topic keeps its marks and questions and receives the new text. In delivery 1, a goal that already has topics only accepts a file containing all of their ids.
- **RN93:** a topic keeps every equivalent id, so importing the same file again asks nothing and duplicates nothing.
- **RN94 (delivery 2):** a topic split in several, or several merged in one, inherits nothing automatically; the user chooses.
- **RN95 (delivery 2):** an old topic with no match is archived with its history; the preview allows keeping it.
- **RN96:** a topic with the same id that moved to another subject moves with its questions. Study records stay.

### Format, update and joining
- **RN97 (update):** when the app finds data in format 1, it converts nothing until the user downloads a copy in format 1 (or explicitly goes on without it, if the copy fails). The same applies to format 2, and to format 3, whose copies also have topics, marks and questions. Format 4 adds `idsEquivalentes` to goals and subjects (RN57). The conversion is a single transaction; other open tabs reload afterwards. An empty database is converted without asking.
- **RN98 (joining):** topics follow RN56 and marks and questions follow RN55. Topics with an equivalent id, or created on each device in the same subject with the same title, become one, keeping the marks and questions of both. Joining a file of an earlier format keeps the fields it does not know from this device. Pace, intervals and other settings are always this device's; the study hours and adjusted days too, except when this device has no hours: then both come from the backup; the adjusted target follows the monthly target.

### Requirements
- **RF13 – Exam data and topics:** RN62 to RN67. **RF14 – Exam file:** RN89 to RN96. **RF15 – Reviews:** RN68 to RN70. **RF16 – Weekly plan, pace, suggestion and projection:** RN71 to RN85. **RF17 – Questions:** RN86 to RN88. **RF18 – Calendar and first steps:** RN99 to RN107.
- *Acceptance:*
  - 6 h left and 21 days on Monday give a 2 h quota; studying nothing gives 3 h the next Monday, and studying 4 h gives 1 h.
  - With A 6 h, B 3 h and C 3 h left and 21 days: 2 h, 1 h and 1 h (`equilibrado` and `alternar`) or A 4 h (`umaPorVez`); after those 4 h, the next week is A 2 h and B 2 h.
  - A 20-minute review of C on Sunday does not take A from the front of the queue.
  - With 2 h from Monday to Friday and quotas of 4 h, 3 h and 2 h, the week fills Monday to Thursday and 1 h of Friday; missing Tuesday fills Friday and sends 1 h to the next Monday, and no day exceeds 2 h.
  - A day off receives nothing and a study on it reduces the following days.
  - Data in format 1 opens intact after the update; joining twice changes nothing.
  - Three complete scenarios (exam with date, own topics with no exam, subjects only) work in the three paces.

## Phase 11 addendum – Registration from the exam notice (edital)
Approved by the user on 2026-12-26 (stage 1). Scripts do the reading; AI is only a fallback the user operates. Everything runs on the device.

- **RN108 (reading):** the user chooses the PDF (up to 50 MB and 600 pages) or pastes the text. The PDF never leaves the device. The reader (pdf.js) is downloaded only when a PDF is chosen, and then works offline. Scanned, protected and invalid files are refused with an explanation. If the syllabus is not found, the user can state its pages.
- **RN109 (jobs and subjects):** when the notice has more than one job, the user chooses one, and only its subjects come, including those common to all jobs, areas or levels. Nothing of the syllabus is silently dropped: text outside every subject is shown in the check. Jobs that the notice numbers but that ended up without subjects are listed when choosing the job.
- **RN110 (topics):** numbered items become topics up to the 2nd level by default; each subject can be changed to only the main ones or to all items. Without numbering, each sentence is a topic. A text over the topic limit is split, never cut.
- **RN111 (check):** nothing is written before the user checks. Another job can be chosen without reading the notice again; choosing the current one keeps what was changed. For each subject: include or not, name, topics (one per line; a line "# Name" starts another subject), join with the previous one, questions, weight and the original text beside it. Two subjects with the same name in the same notice must be joined (one click), renamed or unchecked; the same name in another goal is allowed. The app points out what deserves attention: numbering that jumps, shortened name, missing number of questions, a subject with more than 120 items (it may be more than one), a job without the general or the specific subjects, and questions found that do not add up to the total of the exam.
- **RN112 (exam data):** the app reads the exam date, the discount per error, the questions and the weight of each question. Weight of the subject = questions × weight of each question, reduced in proportion if any exceeds 100. When the notice only states the total of a part of the exam, the total is divided equally among its subjects, the number of questions stays empty and the screen says so. When one number covers a few subjects (a block or a group), it is divided among them in the same way. Without information, weight 1; the screen tells apart a notice that does not state the questions from one that states them but could not be matched, with the page to look at. The discount is stored without appearing on this screen (user's request of 2026-12-26) and can be changed by editing the goal; everything else can be changed here, and the share of the monthly target of each subject is shown.
- **RN113 (writing):** the checked data go through the preview of RN89 to RN91. Questions and weight of the notice are stored in the subject (format 3), apart from the weight in use. New subjects enter the month with the weight of the notice; those already in the month only change with the user's consent. A subject with a similar name is suggested, never linked by itself, and keeps its study time. Reading the same notice again repeats nothing: topics with the same title in the same subject are the same topic.
- **RN114 (AI fallback):** the app writes a request to be copied, the user takes it to the AI of their choice with the PDF, and pastes the answer. The answer is untrusted data: validated, and goes through the same check. The app calls no AI and stores no key.

### Requirement
- **RF19 – Registration from the notice:** RN108 to RN114, in the "Cadastrar pelo edital" screen, reached from Matérias and from the first steps. The JSON file of "Exam file" is imported there too.
- *Acceptance:*
  - A notice with two jobs brings only the chosen job's subjects, with date, discount and weights.
  - Importing twice changes nothing; no study time is lost when linking to an existing subject.
  - A subject, topic, question or weight changed in the check is what gets written.
  - Scanned, protected or invalid PDF: explained, nothing written.

## Tests

- **Unit (Vitest):** all of `src/domain`, with a minimum of **90%** coverage in that directory. Use `vi.useFakeTimers()` and `vi.setSystemTime()` in time and time-zone tests.
- **Components (Testing Library + fake-indexeddb):** registration forms, main table and confirmation modal.
- **E2E (Playwright):** the flows listed in Phase 6, on Chromium and Firefox. Use `page.clock` to simulate the passage of time and sleep.

## Conventions

- Code identifiers (variables and functions) in **Portuguese**, without accents (e.g. `calcularMetaIndividual`). Comments and UI text in Brazilian Portuguese.
- Components in PascalCase, one component per file. Business logic only in `src/domain`, never inside components.
- Database access only through the repositories in `src/db`.
- Commits follow Conventional Commits, in Portuguese (e.g. `feat(cronometro): detecta suspensao pelo heartbeat`).
- No `any` in TypeScript.

## Working rules

- **Always reply to the user in Brazilian Portuguese.**
- Build one phase at a time. At the end of each phase, run the tests, show the results and wait for confirmation before continuing.
- **Do not invent business rules** and do not change the rules confirmed in this document.
- Do not add features, libraries or services outside this specification without asking. Do not build anything from the "Later" or "Out of scope" lists.
- If you find an ambiguity, conflict or uncovered case, **stop and ask** instead of assuming. When proposing something, clearly separate what is a confirmed requirement, what is your suggestion and what is still pending.
- Always preserve the integrity of the history. No operation may physically delete records, except a backup restore confirmed by the user.
- Prioritize simplicity and maintainability.
- Make small, descriptive commits.
- Keep the README up to date (in Portuguese) with: what the app is, how to install, how to run in development, how to run the tests, how to deploy and how to back up and restore.

## Definition of done

- [ ] All of RF01–RF10 implemented, with acceptance criteria verified
- [ ] All of RN01–RN39 respected
- [ ] `npm run lint`, `npm test` and `npm run build` with no errors; coverage ≥ 90% in `src/domain`
- [ ] E2E tests passing on Chromium and Firefox
- [ ] App works offline and is installable as a PWA
- [ ] Automatic deploy to GitHub Pages working
- [ ] Exporting and importing a backup reproduces the data exactly
- [ ] Full keyboard navigation and AA contrast in both light and dark themes
- [ ] `npm audit` with no high or critical vulnerabilities
- [ ] Complete README
