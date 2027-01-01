## Memory rule (mandatory)

If the user tells you anything and says to remember it, or states a rule, convention, architecture decision, domain fact, or product flow that should persist across chats, **add it here immediately**. Do not keep it only in conversation. Keep this file current as we go.

When adding:

- Put the fact in the matching section below. Create a new section if none fits.
- Write it as a durable rule, not as chat recap.
- Do not delete earlier rules unless the user explicitly replaces them.
- Keep wording short and operational so a future agent can follow it without the original chat.

## Architecture (mandatory)

- **Dumb UI.** Components in `components/` render and handle UI-only behavior (open, close, layout, local input). Loading, mutations, validation flow, and business rules live in a custom hook. A component may call a hook; it does not own that logic.
- **Simple models.** New features get a small model that is easy to read. Add a field only when the feature reads or writes it. Shape or index a field when that is what keeps the query fast. Do not add soft-delete, audit, or extra status fields unless the feature needs them.
- **Repository → service → server action.** Match features that already do this (timeline):
  - `lib/*.repository.ts` — data access only.
  - `services/*.service.ts` — business rules. The action calls the service, not the repository.
  - `actions` or `apis` — `"use server"` boundary. Validate input, call the service, return a plain serializable `{ success, error, data }` result.
  - `hooks/` — client logic. Hooks call the server actions.
- Feature code stays in `src/features/<feature>/`. Shared mongoose models live in `src/features/shared/models`.

## UI density

- Copy is direct. Short labels and button text. Do not add helper paragraphs, step walkthroughs, or empty-state essays unless the user asks for guidance.
- Layouts stay compact: small controls, tight padding, short row heights. A surface takes the minimum space needed to show its data.
- Tables and lists show the relevant fields. Prefer many compact rows over a few large cards.
- Do not nest cards. A group header is a muted bar, not a card wrapping a card.
- Feature landing pages do not show a feature-name title or a header Add button. The + on the mobile bottom nav creates. Entity titles (a person, a pace group, a practice set) can stay. Do not add a second title block.

## Color, type, and icons

- Brand colors are defined only as tokens in `src/app/globals.css` (`:root` and `.dark`). Components use semantic classes: `bg-primary`, `text-primary-foreground`, `bg-background`, `bg-card`, `text-muted-foreground`, `border-border`.
- Do not hardcode hex, rgb, or one-off Tailwind colors (`bg-[#…]`, `text-white/70`, `bg-cyan-300`) on components.
- Buttons use the shared `Button` variants in `src/components/ui/button.tsx` only. Destructive actions use the `destructive` variant, which reads `--destructive`.
- Icons come from **lucide-react**, **@hugeicons/react** (`@hugeicons/core-free-icons`), or **react-icons**.
- Decorative icons are bare: semantic color and size, no rounded box, circle, or padded icon container. An icon-only control is the exception, because the button is the hit target. It needs a visible tooltip (`src/components/ui/tooltip.tsx`) and an `aria-label`.
- Motion uses **motion/react**.

## Where UI lives

- `src/components/ui` is shadcn primitives. Do not put feature UI there.
- Cross-feature templates go in `src/features/shared/template`.
- Cross-feature form controls go in `src/features/shared/components`.
- Feature screens go in `src/features/<feature>/components`.

## Shared controls

- Multi-value fields use `MultiSelect` (`src/features/shared/components/form/multi-select.tsx`).
- Dates use `DatePickerInput` (`src/components/date-picker.tsx`) or the form-builder date field. Do not use `type="date"` or `datetime-local`.
- Selects show the visible label, never the raw record id.
- A field with a leading icon uses `InputGroup` (`src/components/ui/input-group.tsx`).
- Numeric steppers are content-width (`w-fit`), not stretched.
- Every delete opens `ConfirmDialog` (`src/features/shared/template/confirm-dialog`). The confirm button uses the destructive `Button` variant.
- Toasts use `toast.success`, `toast.error`, or `toast` from `sonner`. The toaster is already mounted in `ClientProviders`. Do not mount a second one.

## Mobile (`max-width: 767px`)

- Layout chrome (sidebar, header, bottom nav, split panes) uses Tailwind `max-md:` / `md:` so the mobile layout is in CSS. The root layout boot script sets `data-viewport-mobile` before hydration. `useIsMobile` (`src/hooks/use-mobile.ts`) reads that attribute with `useSyncExternalStore`. Do not default the viewport in `useEffect`.
- Authenticated shells use a bottom nav: a floating pill with Home (house), Missions & Tasks (`/missionsandtasks`), and Menu; plus a separate circular **+** beside the pill (same quick-create sheet as before). Each pill tab shows its icon and a short label (Home, Tasks, Menu). Home always goes to `/dashboard`. Active tab uses a muted pill highlight inside the group. Login does not show the bottom nav.
- Menu opens a bottom drawer with no visible title. The drawer is an icon grid, three per row, in this order: MyInsta, Pace, People, Activity. The second row is Activity, then an ellipsis that reveals the remaining apps, including Flashcards, in that same grid.
- `/missionsandtasks` is offline-capable (tasks in IndexedDB, `usertasks.push` outbox). Add it on `public/offline.html` when offline shell changes.
- Prefer `Drawer` (`src/components/ui/drawer.tsx`, `direction="bottom"`) over `Dialog` for profile, comments, attachments, and row detail. Primary actions sit in `DrawerFooter`. Detail editors are a `Dialog` on desktop and a bottom `Drawer` on mobile.
- List pages keep the bottom nav, use a sticky search header with `+` at the right end, and scroll the page. Do not add a nested scroll container around a list unless the pane is a fixed split (a sidebar beside an editor). Tap a card or row to open a detail drawer.
- Form routes hide the header and the bottom nav. Back is a `<` chevron only. A floating secondary action sits bottom-left and save sits bottom-right. Drag-and-drop mounts client-only.
- Split views open on the list, not the first item. The list keeps the bottom nav. The open item hides it. Back is the chevron only.
- Wide tables drop the sticky column and inline actions. Tap a row to open a detail drawer with every field and footer actions. Right-click or long-press still exposes the row actions.
- Multi-step create flows hide mobile chrome. Step rails are icon-only, with a dashed connector and a motion active pill. Choice tiles show icon + name only (`rounded-lg`). Fields stack. Back + Continue/Save stays sticky.
- Dashboard view mode stacks widgets: full width, no rounded corners, no vertical gap. KPI cards are one per row at `4.5rem`. Pie charts use `22rem`. Other charts and content use fixed row heights. Period or summary cards are full width, no radius, `border-b` only.

## Dashboard

- Home (`/dashboard`) shows the timeline events meter (`GenTimeline`) flush to the page sides, then the fajr-day activity bar chart. Do not replace the timeline with a summary bar.
- The activity chart uses the same fajr-to-fajr window as `/activity`. Bar tops show hours and minutes. Default selected states are free, studying, and work. The multi-select keeps at least two states and persists in `localStorage` (`me-dashboard-fajr-states`).

## Missions and tasks

- `/missionsandtasks` has tabs Tasks, Missions, and ??. Only Tasks is enabled. Missions and ?? stay greyed out.
- Tasks live in the `user_tasks` collection. Types are `want`, `need`, and `must`, shown as overlapping badges (`I want to..`, `I need to..`, `I must..`). Titles render with a leading `..`.
- A task card puts the type badge on the top-left edge, the title, deadline or `No deadline`, the actions menu, and the checkbox on the right. Actions are Break it down, Edit, and Delete.
- Mini-tasks expand from the count circle on the card edge. Checkboxes work on the card and in the breakdown drawer. Drag reorder exists only in the drawer. Parent and mini-task completion are independent.
- Create comes from the bottom-nav +. Default sort is creation date. Filter can also sort by deadline or importance (must, then need, then want).
- Tasks work offline: IndexedDB `userTasks`, outbox `usertasks.push`. A remote refresh merges and keeps pending local rows. A local-only task has no Mongo id until sync creates it by `clientId`.

## Dashboards and charts

- Desktop dashboard widgets use `react-grid-layout` on a 12-column grid. Import `react-grid-layout/css/styles.css` with the grid.
- Charts use `ChartContainer` from `src/components/ui/chart.tsx` and recharts. Series colors come from the `--chart-*` tokens through `ChartConfig`.
- A refresh that changes nothing shows a spinner on the refresh icon and a toast. Do not replace the page with a skeleton.

## MyInsta

- Feed-only at `/myinsta`. Likes persist (`liked` boolean). Comments, share, and bookmark are visual only. No collections in v1.
- Images upload to Vercel Blob via OIDC (`BLOB_STORE_ID` or `ME_BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`, `handleUploadPresigned` at `/api/myinsta/upload`). Webhook key: `BLOB_WEBHOOK_PUBLIC_KEY` or `ME_BLOB_WEBHOOK_PUBLIC_KEY`. Mongo stores URLs + pathnames only. Store link must include Production and Preview, not only Development.
- Private Blob URLs need signed GET links on read (`issueSignedToken` + `presignUrl`). Feed images use `next/image` with `unoptimized`.
- Posts are filtered by `userId` from the auth cookie. Delete a post also deletes its Blob pathnames.
- Offline is local-first for viewing and creating posts. Opening MyInsta while online copies posts and image bytes into IndexedDB. New posts save locally and go on the outbox (`kind: myinsta.create`) until `sync()`. Mongo creates use `clientId` so a retry does not duplicate. Likes and deletes stay online-only. A later feature adds an outbox handler; it does not add another database.
- When a navigation cannot load offline, the service worker serves `public/offline.html`. That page lists only offline-capable features. Add a link there when another feature works offline. Home (`/` and `/dashboard`) uses that page while offline.
- The mobile + → create action stores `me-quick-create` until the target feature’s create UI closes (`post`, `card`, `pace`, `task`), so the dialog still opens after the route change.

## People

- A birthday can be set when the person is created or later on their profile. It is a single date, or null.
- Profile links are two-way. Unlink asks for confirmation. Linking from the people list does not.
- Birthday pushes go out from `POST /api/scheduler` at 09:00 Africa/Cairo or the next run after that, on three Cairo days: a week before, the day before, and the day of. Sent keys live on the person as `birthdayReminders` (`year:week`, `year:eve`, `year:day`) for that birthday year. Feb 29 uses Feb 28 in non-leap years.

## Activity

- Sessions store `startedAt`, `endedAt` (null while open), `state` (`work`, `personal_projects`, `praying`, `eating`, `with_friends`, `mashawer`, `studying`, `college`, `training`, `sleep`, `other`), and a nullable `detail`. `free` is not stored; it means no open session. `other` is stored and needs a non-empty `detail` title; every other state stores `detail` as null. The slug stays `other`. Do not store the phone icon or the custom-state catalog. Free time today is elapsed Cairo time minus all logged session time (including sleep). `other` counts as tracked time, not focus and not sleep.
- At most one open session, enforced by a partial unique index on `open: true`.
- "Today" is the Africa/Cairo calendar day. Time math stays in `src/features/activity/lib/activity-time.ts`.
- Activity API (`x-api-key` = `ACTIVITY_API_KEY`, `Cache-Control: no-store, max-age=0`). `GET /api/activity/status` — plain text by default; `?format=json` returns `{ state, since, currentMinutes, totals, freeMinutes }`, and `detail` when the current state is `other`. `POST /api/activity/toggle` and `POST /api/activity/switch` (same handler) accept `{ state }` or `{ state, timestamp?, eventId?, detail? }`; `other` without a title is 400. Plain-text status line on success; `timestamp` ISO UTC (default now, reject invalid or >5m future). `POST /api/activity/sync` JSON `{ events: [{ eventId, state, timestamp, detail? }] }` → `{ syncedIds, currentStatus }` (oldest-first). MacroDroid may keep using `toggle` with `{ state }` only.
- A tap's previous-session close and its new session insert commit in one transaction. `free` only sets that `endedAt`. Every other state, including sleep, mashawer, and other, inserts a session whose `startedAt` is the tap timestamp. Two `other` titles are two activities: Gym then Reading closes Gym and opens Reading. A stored tap matches `startedAt`, `state`, and, when the state is `other`, `detail`. The client event is written in that transaction only after the insert succeeds, and `syncedIds` lists the id only then. A failed insert rolls back, returns 5xx, and does not record the eventId. An existing client event does not skip a tap whose session was never stored. Do not close the open session before the sync loop.
- Toggle has a TODO where Ably publish will go. Do not add multi-user support until that feature needs it.
- The dashboard work chart replaces the app list. It shows average tracked time per day, the last 7 Cairo days, and the last 4 weeks, stacked by state. Rollups: **focus** (work + study + personal), **training**, **tracked** (all stored states except sleep), and a separate **sleep** average. Day popovers show the same rollups. Average rows scale by duration against the longest row in that set (2h is twice 1h). Segments inside one row stay proportional to that row. Activity state colors are tokens `--activity-*` in `globals.css`. A gear on the activity section stores per-state `#rrggbb` overrides in `localStorage` (`me-activity-colors`) and sets those variables on `documentElement`. Charts and legends use icons plus the bars, not text labels.
- `/activity` edits one activity day, from fajr to the next fajr (Africa/Cairo). Before today's fajr, the open day is yesterday. Fajr comes from the Aladhan calendar (Egyptian method, Alexandria). A fetch also stores the surrounding week in IndexedDB (`fajr`). Opened days (sessions and missions) are stored in `activityDays` on the same Dexie database so the page opens offline.
- Gaps inside that window are free rows. Free is not stored. Rows under 5 minutes stay hidden, except the live edge. Opening the current day scrolls to the bottom. A row too short for its clocks hides them and shrinks the name and the duration beside it together. An `other` block shows its `detail` title, in `--activity-other`. The stacked chart keeps one Other segment in that color. Changing or inserting Other on the page asks for the title and stores it in `detail`. Edges snap to 5 minutes. A boundary moves only from the pill handle on that seam, to the left of the clocks. A shared cut keeps both far ends; a cut that would leave a block under 5 minutes deletes it and gives that time to the neighbor. An edge facing a gap stays inside the gap. The open session has no end handle. Its row fades to a dashed edge (about 14px on, 8px off) that travels right. `+` inserts 5 minutes at a touching seam, taken from the following block when it has at least 10 minutes, otherwise from the previous one. A free row also offers an insert at its top and its bottom, taken from that free time.
- A session may store `missionId` (one mission, or null). Assign and create are bottom drawers. Mission cards wrap, several per row, with `completionRate` under the name. Drag a card onto a block to assign it. Tap the name on the block to clear it. Deadline is optional. Creating one sets the rate. Assigning a block does not change it. The page’s + and flag sit under the bottom-nav drawers and hide while an activity drawer is open.

## Pace

- Pace compares done with expected. Done only increases. Falling behind raises expected. Totals are computed, never stored. Amounts are positive integers, one box per unit.
- Schedule expected is owed on the start date, then again after each full Cairo period: a day, 7 days, or the same day-of-month (clamped to the month’s last day and anchored to the original day). A bar can grow by schedule, events, or both. Note chips are stored on the bar.
- Entries are append-only. Undo sets `voidedAt`. The UI voids only the latest non-voided `ui` entry on that bar. `PACE_API_KEY` (`x-api-key` on `/api/pace/*` only) can create groups and bars, post entries, and void `grok` entries. Slugs are fixed at create. Children share the group’s unit. Online only.
- A pace color paints the icon and the done boxes together. Owed boxes stay red. A group color is inherited by every child that does not set its own. A bar color overrides the group. Unset color uses the orange `--pace-done` token. Stored colors are `#rrggbb` or null.

## Client state

- **Zustand** for client state shared across components. Not for a single widget's local open/closed or input state.
- Server reads and writes go through the feature hook and its server actions. Do not add TanStack Query.
- Effects that fetch or set state need a stable guard (cancelled flag or equivalent). Do not put a state update in an effect without one. Do not leave an effect or hook dependency that refetches or rerenders in a loop.

## Typecheck and build

- After substantive TypeScript edits, run `pnpm run build` (or at least the project’s `tsc`/lint step if build is too slow) and fix type errors before finishing. Do not import types from packages unless they are public exports.
