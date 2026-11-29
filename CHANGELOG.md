# Changelog

Notable API additions and breaking changes. For the full commit log, see
[GitHub Releases](https://github.com/mirrorstack-ai/web-ui-kit/releases).

## Unreleased

### Added

- **`VideoPlayer`** (`ui/media/video-player`) — the kit's video player, fed by DATA the way a
  video-core playback attempt supplies it: `src` (the attempt's absolute URL), `expiresAt` (past it
  the player stops with the expired message and calls `onExpired`), `sections` (chapter markers on
  the seek bar + current chapter), `captions` (WebVTT tracks), `poster`, `title`. Controls
  (play/pause/replay, seek, volume, speed, quality when hls.js reports renditions, captions,
  fullscreen of the whole stage), hotkeys (Space/k, ←/→ 5 s, j/l 10 s, ↑/↓ volume, 0–9, Home/End,
  m, f, c, < >), focusable labelled region, buffering and error-with-retry states, every string a
  `labels` override. hls.js is the host's: pass `loadHls`, the kit ships no media stack. The
  host-declared inline **ad slot**: set `ad={{ src, skipAfterSec?, clickThroughHref? }}` and the ad
  plays over the stage (main video paused, hotkeys off, Skip after `skipAfterSec`, click-through
  only for `https:` or same-origin), then `onAdEnd("ended" | "skipped" | "failed")`; ad-core
  extends this component. Exports: `VideoPlayer`, `DEFAULT_VIDEO_PLAYER_LABELS` and the
  `VideoPlayer*` types.
- **Plan card names what a step acts on** — new optional `targets` on a plan step
  (`AgentPlanStep` on the wire, `AgentSidebarPlanStep` on the card; new type
  `AgentPlanTarget` = `{ type: "app" | "module"; id?; name?; ref?; unavailable? }`).
  `useAgentChat` keeps it on a live plan frame and on a replayed plan. The card shows each
  target under the heading as plain text (`<type label>: <name>`; never an id). New optional
  props on `AgentSidebarPlanCard`: `targetTypeLabels` (type → text per locale; no label = the raw
  type) and `labels.targetNewApp` / `labels.targetUnavailable` (shown for a target with no name:
  one that carries `ref`, one that is unavailable). The Approve `aria-label` now reads
  `<approve>: <heading> — <target names>`. A step with an unavailable target shows no Approve.
  A server that sends no `targets` renders as before.

## 0.7.27

### Added

- **`useAgentChat` / `useAgentSession` expose `errorInfo`** — a refused send,
  rerun or conversation load used to collapse into the generic `send_failed`
  / `load_failed` code. The hook now keeps the server's real snake_case
  `code`, plus `status` and `retryAfterSeconds` (read structurally off the
  thrown error; the wait is sanitised: finite, > 0, capped at 24 h), in a new
  `errorInfo` field alongside the existing `error: string | null`, which still
  carries the code for current hosts. A non-server code (`ECONNRESET`, ...)
  falls back to the client-made code. Mid-stream SSE errors set `errorInfo` to
  `{ code }`. The server's free-text message is deliberately not exposed, and
  the console log of a failed send carries only code and status.
- **`agentErrorMessage(code, locale, retryAfterSeconds?)`, `AGENT_ERROR_COPY`
  and `<AgentErrorNotice errorInfo locale />`** — per-locale copy (en, zh-TW;
  add a language with one `AGENT_ERROR_COPY` entry) for each agent refusal
  code plus the wait time. Render a refused turn from these, never from
  server text.
- **Agent sidebar question card and plan card** — the sidebar renders an agent's
  question (ask) as a card the user answers in place, and a multi-step plan as a plan card
  with per-step state (42e011da). Both survive a reload and read as done once resolved.

### Changed

- **Agent plan approval is host-confirmed** — the optional `AgentChatClient.approvePlanStep`
  is removed (a host that implemented it is now ignored, the approve control disappears).
  Pass `confirmPlanStep(planId, stepId, version, hash)` to `useAgentChat` / `useAgentSession` instead; the
  hook exposes `approvePlanStep` and `submitAsk`. Plan replay needs the server to write the
  current plan state into the stored `plan` payload (a step approved later must read
  `approved`, or the card shows the approve control again). `submitAsk` refuses an ask card
  that kept a `local-` id (done without `ask_message_ids`) and sets error `ask_unlinked`.

## 0.7.26

### Security

- **`Sidebar` markdown no longer loads model-written images** — an `<img src>` rendered
  from model text was a data-leak channel (the browser fetches the URL, so a prompt
  injection can encode page data into it). Markdown images now render their alt text
  only (#438). Consumers pick this up by bumping to 0.7.26.

## 0.7.25

### Fixed

- **Release train publishes `module-preview` again** — the workflow ran
  `pnpm -C packages/module-preview publish`, which pnpm forwards to npm 11 as extra
  positionals (EUSAGE). The kit published, the step then failed, so 0.7.20–0.7.24
  shipped no `@mirrorstack-ai/module-preview` and skipped the npmjs mirror. It now
  publishes from inside the package directory. This release carries every change
  since 0.7.19 (Notch `headRadius`, DropdownMenu toggle item and fixes) to both.

## 0.7.24

### Fixed

- **`DropdownMenu` card is `pointer-events-auto`** — under a click-through ancestor
  (e.g. a `pointer-events-none` header that only re-enables item rows) the
  separator, padding and gaps were not hit-testable, so an `openOnHover` menu closed
  when the pointer crossed a divider. The whole card is now one hover/click surface.

## 0.7.23

### Changed

- **`DropdownMenu` separator** — block margin halved (`my-1` → `my-0.5`): the gap on
  each side of the divider goes from 8px to 6px. Hover-open menus stay open over
  the whole card, separator included (now covered by a test).

## 0.7.22

### Fixed

- **`DropdownMenu` toggle item** — the trailing `Switch` is now vertically centred on
  the row (its wrapper was inline and sat ~2.5px high).

## 0.7.21

### Added

- **`DropdownMenu` toggle item** (`checked?: boolean` on an item) — the row renders
  `role="menuitemcheckbox"` with `aria-checked`, no leading icon, the label and a
  trailing `Switch` (sm). Selecting it by click, Enter or Space calls `onSelect`
  without closing the menu. Plain rows are byte-identical when `checked` is unset.

## 0.7.20

### Added

- **`Notch` `headRadius` and `DropdownMenu` `notchHeadRadius`** — round only the
  notch tab's two outer corners, so the tab can be rounder than the body
  (`notchRadius`). Default is the body radius, and the path is byte-identical
  when unset.
- **`Notch` `notchGap`** (#419) — a shorter notch with the same tip and content.

## 0.7.19

### Fixed

- **The release itself.** `0.7.18` was tagged and a GitHub Release created, and
  then nothing was published: the job builds `module-preview` before the kit,
  and `module-preview` compiles against the kit's built types. Until the kit's
  own build runs, `dist/` does not exist and its `tsc` answers TS2307 on the
  import. The kit's `prepublishOnly` does build it — two steps later, inside
  `pnpm publish`. This is why `module-preview` had never been published at all:
  the path failed on every train since it was added. `v0.7.18` remains as a tag
  and a GitHub Release with no package behind it; nothing resolves it, and
  `0.7.19` is the first version that carries this content.

## 0.7.18

### Added

- **`DonutChart` and `PolarChart`** — two categorical charts, hand-drawn in SVG
  on the theme tokens like `Gauge`, `Sparkline` and `TrendChart`, with no
  charting dependency. They take one shape, `ChartDatum {key, label, value,
  tone?}`, and divide by what the numbers MEAN rather than by who asked:
  `DonutChart` for parts of a whole (attempts split into passed/failed/open,
  impressions by placement, with `total` when the denominator is larger than
  what is drawn), `PolarChart` for like-for-like categories that are NOT a
  whole (a correct rate per question, a CTR per placement — stacking rates sums
  to nothing). `measure="count" | "rate"` is a shared formatter rather than one
  each consumer writes: a rate arrives as the ratio a server computed (0.0234)
  and is written as what an operator reads (2.3%), and under it `PolarChart`
  scales against a whole of 1 rather than against its own best category, so a
  chart where nothing exceeds 30% no longer looks like one at 100%. Past six
  categories the palette rotates rather than fading, because in a ring the
  seventh touches the first and an opacity-faded repeat reads as *disabled* on
  a dark background. An empty label falls back to the datum's key and never to
  a word the kit invented — the same blank means "this creative was deleted"
  on one consumer page and "nobody has named this placement" on the next.
- **`@mirrorstack-ai/module-preview`** — a second package, published from this
  repository on the same version and the same train, taking the kit as a PEER
  so a module's preview chrome is the module's own chrome by construction. Its
  purpose is the console's page shell on localhost around a module's real
  mount, so a surface can be reviewed without a platform, a database or a
  tunnel. This release carries the part a hand-rolled harness cannot get right
  by itself: the frame widths the console actually uses, the host's header
  copy, and the locale resolution that makes a `/ui-preflight` sheet mean
  something.
- **`ModulePreview` and `useHostUnsavedBar`** — the shell itself: the console's
  frame and header around a module's real mount, the scene/locale/theme axes as
  the kit's own `DevToolbar`/`SegmentedButton`/`ThemeToggle`, and a faithful
  copy of the host's unsaved bar. The one seam is `mount`, so a module keeps
  its fixtures and its own entry point and inherits everything else. The bar's
  two shapes are declared structurally in `hostTypes.ts` rather than imported
  from `@mirrorstack-ai/app-module-client`: that package is on a private
  registry this repository's CI cannot reach, and two interfaces are not worth
  coupling the kit's build to another package's availability.

## 0.7.17

### Changed

- **License: MIT → Apache-2.0.** The kit is now published under the Apache
  License 2.0. Code contributed before 2026-09-12 keeps its MIT notice in
  `NOTICE`, which ships in the package.
- **Also published to npmjs.com.** `pnpm add @mirrorstack-ai/web-ui-kit` now
  works without a GitHub token. GitHub Packages still receives every release,
  so existing `.npmrc` setups keep working.

## 0.7.16

### Added

- **`SettingsTransfer`.** The copy/paste pair that moves one settings page's
  configuration between applications — staging to production, one tenant to the
  next — without an operator re-entering every field and getting one of them
  subtly wrong. Five modules had grown their own copy of it; this is the shared
  one. The caller keeps what only it can know: the envelope it copies
  (`TExport`) and the `parse` that validates a paste back into its own settings
  (`TImport`). Strings come in through `labels`, per key, defaulting to English
  — the kit holds no catalog, and resolving `t("…")` at the CALL SITE is also
  the only place an i18n usage guard can see the key, so consumers with
  different key conventions share the component without first agreeing on one.

  🔴 **Import loads the DRAFT; it does not save.** Pasting is one keystroke and
  a settings page is a live application's behaviour, so the paste lands where
  every other edit on that page lands — behind the save bar, next to a Reset
  that throws it away. An "import" that wrote straight through would be the only
  control on the page with no undo.

  The paste box carries a real `id`, so its `<label>` actually names it. Every
  module-local copy omitted one, and `FloatingLabelInput` associates through
  `htmlFor`/`id` — the textarea those pages shipped had no accessible name at
  all.

## 0.7.15

### Added

- **`Avatar` accepts `tone="warning"`, which carries NO fill.** An avatar inside
  a warning surface — a pending approval, an unfinished billing transfer — had
  no way to stop being primary. The other two tones tint because they sit on a
  neutral surface and must lift off it; this one sits inside an `Alert` that is
  already `bg-warning/10`, where a tinted frame is one hue washed over itself.
  Border and initials carry the tone; the surface keeps the fill.

## 0.7.14

### Fixed

- **`useUnsavedSnackbar` keeps its baseline in state, so writing it brings the
  bar back.** `isDirty` is derived during render, so only a render re-evaluates
  it — but the baseline lived in a plain ref, and every write that mattered
  happened OUTSIDE a render: `restore()` on a rejected save, and the effects and
  promise handlers in which callers rebase `savedRef.current` themselves. The
  write mutated the comparand and then waited for someone else to re-render. A
  save cancelled at a step-up reauth dialog is the case where nobody does — the
  page's `setState` closing the dialog flushes before the rejection microtask —
  so the bar stayed dismissed with the user's edits still on screen and no way
  to submit them. `savedRef` keeps its `{ current }` shape; the write now also
  schedules a render. An equal-value write is guarded, so a caller that rebases
  the baseline on every clean render costs nothing — React's own same-value
  bailout does not cover this position (after the first update one fiber of the
  pair carries a stale lane, so an identical value still schedules a render).

## 0.7.13

### Added

- **`SettingRow` accepts `leading`.** A mark, icon or badge in FRONT of the
  text, for a row whose subject is a thing rather than a setting — the recipient
  of a pending transfer, the member a permission belongs to. `title` and
  `description` are plain strings, so a caller with a mark to show previously
  had to hang it off `control`, where it reads as decoration on the action, or
  rebuild the row by hand and drift out of step with this one.
- **`Avatar` accepts `tone`.** `primary` (default, unchanged) or
  `onPrimaryContainer`. The decorative frame is `bg-primary/20 border-2
  border-primary` with `text-primary` initials, which is only legible on a
  NEUTRAL surface — on a `primary-container` panel it draws two tones of one hue
  on top of each other and the border goes invisible, worst on the palettes
  whose accent is palest. Consumers were overriding the frame by its SIZE class,
  which silently stops matching the day the size changes.

### Fixed

- **`AppSwitcher`'s closed trigger is opaque.** It floats in a band the host
  renders `absolute … pointer-events-none` with no fill, so a page scrolling
  underneath showed THROUGH the control. Filled from `background` rather than a
  surface token: the job is to occlude what passes under, and the page's own
  colour does that without drawing a second card on top of the notch the trigger
  already sits in — and it follows a themed host, which a fixed token cannot.
  The open trigger still paints nothing: the notch is one path whose 1px stroke
  is CENTRED on it, so any fill there covers the inner half and the border reads
  as cut away.
- **`AppSwitcher` draws its outline in the frame that opens it.** The outline
  was measured only inside `requestAnimationFrame`, leaving one painted frame
  with the card open and nothing drawn behind it — the whole control blinked
  transparent on every open. It now measures in a `useLayoutEffect`, which runs
  BEFORE the browser paints, and keeps the rAF as a correction for a font or
  image that lands in the same frame. (A plain `useEffect` would not have
  fixed it — it is passive and runs after paint, so it would only have made the
  blank frame shorter.)
- **`AppSwitcher` transitions its radius with its fill.** The open/closed class
  swap is instant, so animating the colour alone showed a frame of hard bottom
  corners as the tab opened.

## 0.7.11

### Added

- **`formatDate` accepts `Intl.DateTimeFormatOptions`.** Callers can request a
  date-and-time representation without maintaining a module-local formatter;
  omitting options preserves the existing numeric-day/short-month default.
- **`Dialog` accepts `initialFocusRef`.** Destructive and form dialogs can
  identify the first intentional focus target without racing the portal.

### Fixed

- **Dialogs are isolated to the document and module mount that rendered them.**
  Portals no longer escape a module boundary, scroll locks are per document,
  and a single topmost-dialog stack owns Escape, focus trapping, and opener
  restoration for nested and sibling dialogs.

### Changed

- **Only CSS is marked side-effectful.** JavaScript remains tree-shakeable while
  package-owned theme styles survive module CSS compilation and packaging.

## 0.7.10

### Changed

- **`AppSwitcher` menu floor is 256px (16rem), was 272px (17rem).** The extra
  rem bought nothing at the row padding in use and left the panel wider than
  every other dropdown on the surface. Still a `min-width` FLOOR rather than a
  fixed width, so 0.7.9's fix stands: a long app name widens the panel, and the
  trigger's label still cannot shrink it.

## 0.7.9

### Fixed

- **The `AppSwitcher` menu is no longer sized by the trigger's label.** The
  container is `w-fit`, so a switcher whose current app is called 帳號 opened a
  menu about that wide: every row's label hit `truncate` and every description
  hit `line-clamp-1`. A menu whose entire job is to describe the places you can
  go described none of them, and the shorter the current app's name the worse it
  got — exactly backwards.

  The open panel now holds a 17rem floor. A floor rather than a fixed width, so
  a long app name still widens the tab and the panel follows it instead of
  wrapping under it.

## 0.7.8

### Fixed

- **`useUnsavedSnackbar` no longer announces a save it did not wait for.** The
  Save action marked the form clean, called `onSave()` without awaiting it, and
  toasted "Saved" 50ms later — unconditionally. For any save that can be
  interrupted (a step-up reauth dialog, a slow request, a 403) success was
  announced *before* the write: web-account's org members page reported
  "群組已更新" the instant Save was clicked, while the reauth prompt was still
  on screen.

  A **failed** save was worse: the bar had already been dismissed and the form
  marked clean, so the edits stayed on screen with no way to submit them.

### Added

- `onSave` may now return a promise. The confirmation waits for it; a rejection
  restores the previous baseline so the unsaved bar comes back and the work can
  be retried. A void return keeps the old fire-and-forget behaviour, so existing
  callers are unchanged.
- `savedMessage` — text for the confirmation toast, or `null` to suppress it for
  callers that announce their own localized outcome. (The built-in string is
  hardcoded English, so anything localized wanted this.)

## 0.7.7

### Fixed

- **`ImageCarousel` caption descriptions keep the line breaks their author
  typed.** The description rendered in a plain `<p>`, so HTML collapsed every
  newline into a single space: an org that wrote a multi-line caption for its
  login page got one run-on line, in the console's own preview and in
  production alike, with nothing on screen to explain why. `whitespace-pre-line`
  keeps the breaks and still collapses runs of spaces, so a stray double space
  does not become a visible gap.

  The title is deliberately unchanged — it is one line by design, and the two
  are not the same kind of text.

## 0.7.6

### Added

- **`ReauthDialog` accepts `labels`.** Every string below the title — the two
  method prompts, both CTAs, the switch links, the resend line, the passkey-setup
  nudge, and the five error fallbacks — was hardcoded English, so a Chinese
  console popped an English dialog in front of the one action that most needs to
  be understood. `title` and `description` were already props and stay props:
  those two are overridden for CONTEXT ("verify before deleting this app"), not
  for language.

  Every key is optional and falls back to the previous English, so existing call
  sites are unchanged and a key added here later cannot blank one out. See
  `ReauthDialogLabels`.

## 0.7.3

### Fixed

- **Dialog no longer shifts the page it is opened from.** The dialog rendered its
  two `fixed` divs inline, so they were layout children of whatever container
  held the call site. Under Tailwind v4 `space-y-*` compiles to
  `:where(& > :not(:last-child)) { margin-block-end }` — margin on every child
  except the last — so opening a dialog inside a `space-y-*` container changed
  which element matched `:last-child`, and the previously-last element silently
  gained bottom margin. The container grew and the content moved, with nothing
  in the dialog's own styles to blame.

  The `!m-0` the dialog carried could not help: it zeroed the dialog's own
  margin while v4 puts the margin on the sibling. It was written against v3's
  `~`-combinator form (margin-top on later siblings) and had looked correct ever
  since. It is removed rather than left as load-bearing cargo.

  Dialogs now render through `createPortal` to `document.body`, which makes the
  whole class of bug structurally impossible for every consumer instead of
  requiring each call site to avoid spacing containers.

  Consumers can drop any local `scrollbar-gutter`/spacing workarounds added for
  this; none is needed now.

## 0.7.2

- **The app switcher is clickable again.** 0.6.25 gave the desktop nav column
  `relative z-30` so the navigation rail's hover label would paint above the
  content column. The `AppShell` band that hosts the app switcher sits at
  `absolute top-2` — deliberately over the nav column's top-left corner, which
  is why that column is `justify-center` — but it was still at `z-20`. The
  column therefore won hit-testing across the whole corner: it is a full-height
  box that paints nothing there, so clicking the switcher trigger, or any item
  in its open dropdown, hit the column and did nothing. On a host with a
  `w-72` `NavDrawer` (account.mirrorstack.ai) the trigger was completely dead;
  with a narrower rail, only its left part was.

  The band moves to `z-40`, above the column and below the `z-50` overlay tier
  (dropdowns, agent sidebar) and `z-[60]` dialogs. It keeps
  `pointer-events-none`, with `pointer-events-auto` only on the switcher itself,
  so out-ranking the column cannot blanket-block the navigation underneath. The
  overlaying agent sidebar moves `z-30` → `z-50`, matching its docked branch, so
  it still covers the switcher while its scrim is up.

## 0.7.1

- **Autofilled fields keep the design system's tokens.** Chrome/WebKit painted
  its own background and ink on `:-webkit-autofill`, so autofilled inputs,
  textareas, and selects showed the UA's yellow background with UA-colored text.
  The result was illegible in the dark theme and off-system in the light theme.

  The ink and caret are now pinned to `--color-on-surface` with
  `-webkit-text-fill-color`, because the UA applies its `color` with
  `!important` and `color` alone cannot win. The UA background is neutralised
  with a zero-duration, seven-day-delay `background-color` transition because
  it cannot be overridden directly. The autofilled value's `::first-line`
  inherits the field's font, so it renders in the field's own type and size.

  Surfaces whose field text does not use `--color-on-surface` can set
  `--ui-autofill-ink` as a per-surface override. One rule set covers both themes
  because the tokens inherit from `<html>`.

  `transition` is a shorthand, so that freeze would otherwise replace the whole
  transition list and stop `transition-colors` from animating on an autofilled
  field. It therefore re-declares the colour properties a field animates —
  `border-color`, `outline-color`, `text-decoration-color`, `fill`, `stroke` —
  at the field's own duration and easing. Only `background-color` and `color`
  stay frozen, so an autofilled field does not take the `focus:text-primary`
  tint; typing clears the autofill state.

  `FloatingLabelInput`'s `inverse` variant sets `--ui-autofill-ink` to
  `--color-inverse-on-surface`, so an autofilled field on an inverse surface
  keeps its contrast instead of falling back to `--color-on-surface`.

  There is no automated test. jsdom matches `:-webkit-autofill` on an ordinary
  input and models neither the UA's `!important` paint nor the delayed
  transition, so a jsdom test would pin nothing and give false confidence. This
  is verified with real Chrome/WebKit autofill in both themes.

## 0.6.22

- **`Popover`** — a generic anchored overlay primitive. Hover and focus are
  independent reasons for it to remain open, so leaving with the pointer does
  not close a popover the keyboard still has focused. Escape and outside
  interaction clear every open reason and close it immediately.

  Click and tap activation are supported as well. On touch, the first tap
  reveals the card and suppresses the trigger link's navigation; the second tap
  follows the link. A mouse click opens the popover without ever suppressing
  navigation, because mouse users can already preview the card by hovering.

  React 18 is genuinely supported under the existing `react: ">=18"` peer
  range. Positioning, focus restoration, and observation now use a
  layout-neutral wrapper owned by `Popover`, rather than a ref injected into
  the caller's element. A dedicated `react18` Vitest project runs the popover
  against a real React 18 renderer so this cannot regress unseen.

- **`UserIdentityCard`** — the standard way to render a person. Always shows
  name, email and avatar together. It now takes `href` and renders the anchor
  itself instead of trusting the caller to pass one; both the trigger and the
  name inside the card are real links, so they support middle-click, copy-link,
  and assistive navigation.

  Paired with `Popover`, this replaces the pattern of printing a bare actor
  UUID in audit and provenance surfaces: show the person's name, and let the
  card carry the detail on hover or focus.

## 0.6.21

`AppShell`'s mobile bottom nav no longer forces full width below 640px. It was
`w-full` there and content-width from `sm` up, so the pill stretched edge to edge
on a phone and read as a bar welded across the viewport rather than the floating
pill it is on every wider screen. `max-w-full` alone caps it without dictating a
width, so a two-item nav stays narrow. This also retires the `sm:!w-auto`
`!important` that existed only to beat a module bundle's injected global
`.w-full` — with no `w-full` class on the element, that rule has nothing to match.

- **Relative dates now follow the caller's locale.** `formatRelativeDate` and
  `formatDate` accept an optional locale and use the platform's `Intl`
  formatting, including localized relative terms such as today and yesterday.
  Omitting the locale still uses the runtime default, but its English relative
  strings deliberately change from capitalized abbreviations such as `Today`
  and `3d ago` to Intl's lowercase, spelled-out wording such as `today` and
  `3 days ago`. Invalid dates now return an empty UI label, invalid locale tags
  fall back safely to the runtime default, and future dates use relative text.

  Relative wording is bucketed by **local calendar day**, not by elapsed hours.
  That distinction is load-bearing: a time later the same day reads `today`
  rather than `tomorrow`, a moment thirty minutes past midnight reads
  `yesterday` rather than `today`, and a DST transition no longer collapses two
  calendar days into one or pushes a seven-day span into the `6 days ago`
  bucket.

## 0.6.20

- **Shared skeleton-loading primitives.** Adds `skeletonPreview()` for an
  SSR-safe, call-time `?skeleton` design-preview branch and `SkeletonRegion`
  for localized loading announcements that hide decorative placeholder boxes
  from assistive technology. Both primitives and `SkeletonRegionProps` are
  exported from the package root.

## 0.6.19

- **`Dialog` title sits closer to its body.** The title's bottom margin drops
  from `mb-4` to `mb-3`. At `mb-4` a short title read as detached from the
  content it introduces, particularly in confirm dialogs where the body is a
  single line. Affects every `Dialog` and everything built on it
  (`TypeToConfirmDialog`, `ReauthDialog`).

## 0.6.0

- **Fix: `NotchGrid` no longer lets distinct panels overlap or render flush at
  `gap=0`.** Two unrelated components (different keys, no shared `groupKey`,
  different themes) placed on touching cells used to render with their
  outlines overlapping by `2·panelBleed` px — the later-painted panel visually
  cutting up into the one above it — because `panelBleed` dilates every
  outline outward and `gap=0` applies no counter-erosion. `NotchGrid` now
  nudges each component's rendered POSITION apart from a touching distinct
  neighbour by enough to cancel that dilation plus a guaranteed
  quarter-cell seam, along whichever axis the pair is touching on. Every
  component's own outline shape (`gap`/`panelBleed`) is left exactly as
  configured — nothing about how an individual panel renders changes, only
  where it sits. Components with room to spare are unaffected.

## 0.5.16

- **New `ServiceLogcat` dev component.** A service log console (promoted from
  `web-applications`) for streaming module/service logs. Purely presentational:
  the caller supplies `logs: LogEntry[]` (chronological, oldest first) and the
  component owns all internal state — text filter, severity-floor filter
  (`All` / `Warn+` / `Errors`), live-tail toggle, and a single-open accordion.
  It reverses entries to newest-first, pins to the top while tailing, anchors
  the reading position when new lines are prepended, and expands an access-log
  line's request/response body (pretty-printed JSON) on click. Exports
  `ServiceLogcat`, `ServiceLogcatProps`, and the `LogEntry` / `LogLevel` types
  consumers use to type the array they pass in.

## 0.5.15

- **Graph physics auto-parks when settled.** The force-directed `Graph`'s
  `requestAnimationFrame` loop previously ran forever — every frame re-ran the
  O(n²) force step and re-reconciled the whole SVG, for the life of the page,
  even after the layout had visibly stopped moving. It now parks itself once
  every revealed, unpinned node falls below a sub-pixel velocity threshold and
  nothing is driving motion, and re-arms within a frame on drag, replay/reseed,
  or resize. An idle graph now costs no per-frame work — material for pages
  that mount several graphs at once. No API change; the settle look, BFS reveal
  (replays on `replay()`), and node dragging are all unchanged.

## 0.5.10

- **Warm dark theme.** The dark-mode neutral tokens shift from cool near-black
  (`background #000`, `surface #101417`, blue-grey `surface-variant`/`outline`)
  to a warm `#1a1a18` charcoal family on a `#14110f` base, with warm off-white
  ink (`on-surface #e8e2d7`) and warm muted/outline tones. Only the neutral
  surface/ink ramp changes — every brand and semantic accent (primary,
  secondary, tertiary, error, success, warning) is untouched, so contrast pairs
  hold. Light mode is unchanged. Every app inherits the warmth via
  `bg-background` / `bg-surface` / `text-on-surface`; no app-level overrides.

## 0.5.9

- Agent sidebar reload **clobber fix**: a mount-time mutation (the host bridge's
  `setOpen`, a route-driven tab change) could `put` the empty, un-hydrated strip
  before the mount GET settled, permanently overwriting the server's saved
  state with `{tabs:[], placeholder width}`. Reloads then "reverted to default /
  new chat" and stayed. `schedulePut` now refuses to persist until the strip has
  hydrated (the flag is set even on GET failure, so saves never stall). This is
  the live-reproduced root cause that 0.5.7/0.5.8 did not resolve. Regression
  test included (a pre-hydration mutation must not `put`).

## 0.5.8

- Agent sidebar reload reliability: the persisted drag-width and the restored
  tabs/active conversation are no longer lost on reload. Fixes two races — the
  controlled-open width *seed* placing a placeholder before the async width
  fetch resolved (saved width discarded), and a focus/refetch or host mutation
  during the in-flight tab hydrate stranding a fresh "new chat" draft over the
  restored conversation. The fetched width is now authoritative once, and the
  first load wins regardless of source.
- `AgentSidebarHeader`: deleting a conversation now opens a destructive
  confirmation dialog (fires only on confirm), with optional localizable labels
  (`deleteConfirmTitle`/`deleteConfirmMessage`/`deleteConfirmConfirmLabel`/
  `deleteConfirmCancelLabel`).
- `AppShell`: content gutter tightened at xl (`xl:px-12` → `xl:px-10`).

## 0.5.7

- `AppShell`: new optional controlled-open props `open?` / `onOpenChange?`. The
  agent sidebar's open/closed state can now be driven (and persisted) by the
  host — on reload the shell paints the persisted open flag instead of always
  deriving visibility from width. Uncontrolled usage (`open === undefined`) is
  unchanged.
- Agent sidebar: a persisted drag-width is now restored on **reload**, not just
  on the next open gesture (the fetched width is reconciled into the rendered
  state on mount; a user gesture landing before the async fetch is never
  clobbered).
- `AgentChatClient` / `useAgentChat` / `useAgentSession`: new `deleteConversation`
  (optimistic history removal + open-thread clear, rollback on failure) backing
  the existing history trash-icon control.
- `AgentSidebarMessages`: the empty-state icon no longer renders inside a filled
  background box (the redesigned `Logo` carries its own brand fill + transparent
  centre).

## 0.5.2

- `AgentSidebarMessages`: new optional `emptyState?: ReactNode`. When the
  thread has no messages the component renders this node (a host-supplied
  personalized opener like "Hi, Sam, ask me anything about this app") in place
  of the list, so a freshly-opened sidebar is never a blank pane. Omit it and
  the kit shows a soft generic line — existing consumers are unchanged.
- `AppShell`: new optional `agentEmptyState` on the agent sidebar surface,
  re-exporting the `AgentSidebarMessages` `emptyState` type. Rendered in the
  agent body when no `agentSidebarContent` is wired (undefined-safe; the
  existing `agentSidebarContent` pass-through is unchanged).
- The empty-state is branded with the MirrorStack logo above the opener
  (mirroring `AgentGreeting`). Suppress it with `hideEmptyStateLogo` on
  `AgentSidebarMessages` or `hideAgentEmptyStateLogo` on `AppShell` (both
  default to showing the logo).

## 0.5.1

- `AppShell`: the drag-resized agent sidebar width now persists across reloads.
  The chosen width is saved to `localStorage` (key `ms.agentSidebar.width`) on
  resize and restored on reopen — closing/collapsing no longer forgets the size.
  SSR-safe (read in an effect after mount, default on the server pass);
  rehydrated values are clamped to the drag bounds and corrupt/out-of-range
  values are ignored. No host changes required — every `AppShell` consumer
  inherits it.
- `SidebarProvider`: new optional `persistKey` / `minOpenWidth` / `maxOpenWidth`
  props and a `lastOpenWidth` context value to drive the persisted reopen size.
  New `SIDEBAR_WIDTH_STORAGE_KEY` export.

## 0.5.0

Agent sidebar surface reachable through `AppShell`, headless agent-chat hooks,
persisted cross-platform tab strip, Markdown replies. **No breaking changes**;
all new props/exports are optional. Minor bump (vs the usual pre-1.0 patch) to
mark the agent-sidebar surface reaching feature completeness.

- `AppShell`: forwards the controlled agent sidebar surface — tabs
  (`agentTabs` / `activeAgentTabId` / `onSelectAgentTab` / `onCloseAgentTab` /
  `onNewAgentTab`), history rename/delete (`onRenameAgentConversation` /
  `onDeleteAgentConversation`), queued chips (`agentQueuedMessages` /
  `onCancelAgentQueued`). (#285)
- `AppShell`: forwards the sidebar label/i18n surface — `agentHeaderLabels`,
  `agentInputLabels`, `agentInputPlaceholder`. (#286)
- `useAgentChat(client, opts)` / `useQueuedAgentSend(chat, scopeKey)` (new
  hooks): headless agent-chat state machine (SSE streaming, tool-call rows,
  replay, history, optimistic rename/feedback) + FIFO send queue. Transport is
  injected via the new structural `AgentChatClient` type — no
  api-client-shared dependency. Also exports
  `groupConversationsByRecency`. (#288)
- `useAgentTabs(persistence, opts)` (new hook): cross-platform persisted agent
  tab strip — hydrates on mount, debounced last-write-wins persistence on
  open/close/select/reorder, focus refetch for multi-host convergence; drafts
  are never persisted. Persistence is injected via a structural interface — no
  api-client-shared dependency. (#290)
- `AgentSidebarReply`: streamed replies render as Markdown (headings, lists,
  code, links, emphasis) instead of plain text. (#283, regression-locked
  in #287)
- `Sparkline`: new `strokeWidth` and `opacity` props. (#282)
- Fix: active-tab notch curl no longer overlaps the agent sidebar header
  action icons. (#284)

## 0.4.9

- `AgentSidebarInput`: new optional `detail` field on `AgentSidebarInputModel` —
  right-aligned secondary text at the end of each model row, before the info
  icon (e.g. `"$3/$15"` per-MTok pricing). **No breaking changes.**

## 0.4.7

- `AvatarStack`: new `total` prop — when `items` is a server-capped preview,
  the `+N` overflow chip reports `total - visible` instead of deriving from
  `items.length`. Defaults to `items.length`. **No breaking changes.** (#271)

## 0.4.6

- `AvatarStack` (new): overlapping row of `Avatar`s for member previews —
  `max` total visible slots with a `+N` overflow chip (capped at `99+`),
  per-size overlap, and an always-visible `trailing` avatar that never
  collapses (e.g. the owning org rendered square at the end of a member
  stack). **No breaking changes.** (#269)
- `Avatar`: new opt-in `opaque` prop — paints a surface backdrop behind the
  translucent initials fallback so overlapped avatars fully occlude. Default
  rendering unchanged. (#269)

## 0.4.5

- `AgentGreeting`: new `size` prop (`"hero"` default | `"compact"`). Compact
  scales the surface for dashboard tiles and other dense containers:
  left-aligned, `text-lg` heading, 40–112px auto-grow input, `sm` action
  buttons. **No breaking changes**; the default rendering is unchanged. (#265)

## 0.4.4

Mobile navigation support for the app shell. **No breaking changes**; all
defaults unchanged. (#264)

- `AppShell`: new `mobileNavigation` slot + `mobileNavigationVariant`
  (`"bottom"` pins it to the content area's bottom edge below `lg`, stepping
  aside while a snackbar shows; `"drawer"` opens it — or `navigation` — from a
  floating menu button as a modal slide-in).
- `BottomNavItem` (new): M3-style bottom-nav destination — stadium active
  indicator, label only while selected, square/circle `customIcon` frame.
- `NavigationRail`: new `orientation="horizontal"` for bottom-nav pills.
  Exports `NavigationRailOrientation`.
- `DropdownMenu`: new `placement="top"`, `size="lg"` touch density, and
  `menuClassName` escape hatch; rounder card.
- `SnackbarProvider`: new `useSnackbarVisible()` read-only probe.
- `Notch`: `notchOffset` now honors its documented semantics (positive = from
  left) on the top edge too; consumers no longer pre-mirror it.

## 0.4.3

Additive `NotchGrid` props for fine-resolution and framed layouts, plus drag
polish. **No breaking changes**; all defaults unchanged.

- `NotchGrid`: new `contentPad` prop (default `"16px 8px"`) — lower it for
  fine-resolution grids where a tile may be only a fraction of a block tall and
  the default would over-pad short cells.
- `NotchGrid`: new `panelBleed` prop (default `0`) — expands a panel's outline
  outward so its frame can match the full inter-tile gap instead of half of it.
- `BlockShape` / `gridOutlinePath`: new `bleed` option (the inverse of `gap`) —
  dilates the outline outward; the SVG grows so the widened frame isn't clipped.
- Drag: the drop target now shows a dashed indicator for both outer-tile and
  sub-item drags; a tile dropped on an occupied cell lands at the nearest free
  cell to where it was aimed; a window-level backstop guarantees the drag
  releases even when pointer capture is lost. (#263)

## 0.4.2

Additive component variant — adopted to replace chrome the consumer apps were
hand-rolling (surfaced by the className-duplication audit). **No breaking
changes**; all defaults unchanged.

- `SegmentedButton`: new `variant="boxed"` — a bordered connected track with an
  inset selected pill, alongside the default gapped `"pills"`. Exports
  `SegmentedButtonVariant`. (#257)

## 0.4.1

Internal cleanup from the structure-review follow-up. **No consumer-facing API
change** (no export names, props, or behavior changed).

- Re-sectioned the public barrel (`index.ts`) by category (export surface
  verified identical).
- `ButtonColor` is now derived from `Tone` (`Exclude<Tone, "success">`) — same
  five members.
- graph-side cards compose `Surface` instead of a duplicated class constant.
- CONTRIBUTING: corrected the component-category list and added the
  vocabulary + hook-placement conventions.

## 0.4.0

Minor bump (not patch) because this release contains a breaking **behavior**
change and a public-export removal, layered on the internal simplify + structure
passes (a 45-finding audit + a structure review). All component public export
**names** are otherwise unchanged.

### ⚠️ Breaking

- **NotchGrid** `primitives` now defaults to `{}` (previously the built-in
  eight). Opt in explicitly:
  `<NotchGrid items={…} primitives={defaultPrimitives} />`. This removes the
  static surface→visualization import edge so grid-only consumers no longer
  bundle all eight block components.
- Removed demo-only `mockAgentHistory` / `mockAgentMessages` from the public API.

### Fixed

- **FloatingLabelInput** now forwards native HTML attributes (`autoFocus`,
  `name`, `required`, `onKeyDown`, `autoComplete`, …) — fixes focus in
  `EditableField` and `TypeToConfirmDialog`.
- **Accessibility** — focus-visible rings on Button/IconButton/nav controls,
  `aria-current` on active nav items, AppSwitcher disclosure semantics,
  accessible names for StarRating/StatusIndicator/status dots, ReauthDialog
  title, OptionList empty-row role, disabled Combobox chevron, MultiQuestion.
- Shared `status → CSS var` helper (`dataStatusVarColor`); deduped Gauge/
  DataList/Timeline. Doc/comment rot (`info` variant; `Graph` `nodeSize`).

### Added

- **Icon** `fill` prop (Material Symbols FILL axis); StarRating uses it.
- Exported `ButtonVariant`/`ButtonColor`/`ButtonSize`, `ComboboxSize`,
  `FloatingLabelInputSize`.

### Changed (structure — internal moves, public export names unchanged)

- New `blocks/` category for the 8 NotchGrid tile primitives; `chart/` dissolved;
  `data/`→`display/`, `files/drop-zone`→`inputs/`, `state/`→`dev/`;
  `LogoMirrorStack`→`Logo` (export name unchanged).
- Removed the `AgentSidebar`/`GraphSide` re-export barrels; extracted
  `PrimitiveRegistry`/`ItemKey` and `GraphSideNode` into local `types.ts`.
- Navigation `variant="danger"` deprecated for `"error"` (soft alias, still works).

## 0.3.10

Keeps the 0.3.9 drop-`info` change (`Alert` and `Badge` have no `info`
variant; `Alert` gained `primary`/`secondary`). This release layers the
unreleased component work on top of that baseline.

### Components

- **DataList** — labeled key/value list surface for compact record
  displays.
- **DataTable** — column-driven data table with typed `DataTableColumn`
  definitions.
- **StarRating** — interactive/read-only star rating control.
- **Timeline** — vertical event timeline (`TimelineEntry[]`).
- **StatusIndicator** — status dot/label with `StatusLevel` severities.
- **Gauge** — radial value gauge.
- **notch-grid primitives** — `defaultPrimitives` registry wiring the
  above (plus `MetricBlock`/`Sparkline`) into `NotchGrid` by default.

### Enhancements

- **Sparkline**, **Graph**, **GraphSideSetting**, **Breadcrumb**,
  **FloatingLabelInput**, **Icon**, **SegmentedButton**, **NotchGrid** —
  assorted refinements pulled from the unreleased snapshot.

## 0.3.5

### Components

- **NotchGrid** — now publicly exported (the v2 component landed in the
  tarball at 0.3.4 but was not re-exported, so it was not importable). A
  desire-driven notched layout for the dynamic-ui wire format: items
  declare position/shape priorities, the solver packs them, and each
  placement renders as a themed `BlockShape`. Supports the gain-1-col /
  `1fr` auto-sizing rule (`cols="auto"` + `blockMin`), outer drag-to-place,
  and sub-item drag + promote-to-top-level. Exports `NotchGrid` plus its
  public types (`NotchGridProps`, `NotchGridItem`, `NotchSubItem`,
  `NotchGridUI`, `PrimitiveRegistry`) and the desire/theme model types
  (`Desire`, `Pos`, `Mask`, `Priority`, `NotchTheme`). Design doc:
  [`mirrorstack-docs/architecture/notch-grid-v2/`](https://github.com/mirrorstack-ai/mirrorstack-docs-internal/tree/main/architecture/notch-grid-v2).

## 0.3.4

### Components

- **Dialog** — compensate for scrollbar-gutter when locking body scroll,
  so opening a dialog no longer shifts the page content under it.

## 0.3.3

### Components

- **PageHeader** — new top-of-page header. `h1` title with optional
  description and three optional slots:
  - `path` — back link / breadcrumb above the title
  - `leading` — avatar or icon marker left of the title block
  - `tail` — picker / button / status pill right of the title block
  Mid-page sibling is `SectionHeader` (h2). Replaces the duplicated
  `text-2xl font-bold + on-surface-variant <p>` shape across the
  settings, profile, and module pages.

- **Breadcrumb** — navigable path trail, rendered as
  `← <root> / <…> / <next-level-up>`. The canonical content for
  `PageHeader.path` when a page has more than one level of "where you
  came from". Each segment is an anchor; the back arrow is implicit
  (a trail IS where you came from). Lives under `navigation/`.

## 0.3.2

### Components

- **SectionHeader** — new bare-style section header (title + optional
  description + optional right-aligned action). Sibling of
  `SectionLabel` (uppercase chip) and `SettingRow` (bordered card row).
  Use above a content area when you want the Claude-style "bold title,
  muted description, no card chrome" treatment — sections separate by
  parent gap only.

## 0.3.1

### Internal

- **notch-grid v2** — first salvage slice. Pure-lift utilities from the
  closed v1 stack: `grid-outline.ts` (SVG outline tracer), `breakpoints.ts`
  (responsive resolution), `BlockShape.tsx` (rounded-mask React adapter).
  No public exports yet — these are wired up in a later slice when the
  `<NotchGrid>` component lands. Design doc:
  [`mirrorstack-docs/architecture/notch-grid-v2/`](https://github.com/mirrorstack-ai/mirrorstack-docs-internal/tree/main/architecture/notch-grid-v2).

## 0.3.0

### Components

- **DropdownMenu** — new `notchWidth?` / `notchHeight?` props (default
  52 / 46) to tune the notch tab per instance; new `useNotch?` prop
  (default `true`) — set `false` to render a plain bordered popover
  below the trigger (for selects, period pickers, anywhere the kit's
  signature notch doesn't fit). Trigger wrapper `z-[51]` now conditional
  on `open` so adjacent closed triggers no longer poke through an open
  menu. Container padding tightened (`py-1.5 px-1` → `p-2`); item style
  refreshed to match `AgentGreeting`'s model picker
  (`items-baseline gap-2 rounded-lg px-2 py-1.5`).

- **Graph** — playback physics fix: non-revealed nodes are now skipped
  from force-sim during replay so the topology forms cleanly instead of
  contorting through hidden nodes. Zoom-aware label LOD: per-node
  opacity fades with degree, pinned/focused/hovered/tag nodes always
  visible.

- **AgentGreeting** — new `hideInput` prop for layouts that only need
  the heading + logo without the chat input.

- **NavItem** — vertical padding refresh `py-3` → `py-2.5`.

### Notes

All additions are backwards-compatible (new props are optional with
defaults preserving existing behavior).
