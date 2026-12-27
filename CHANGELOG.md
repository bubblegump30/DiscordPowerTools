# Changelog

## 1.7.0 — Bug fixes and quality of life

### Fixed

- Picking a reply saved the quoted message instead of the reply. Picking a message that linked to another message saved the linked one.
- Consecutive messages were saved as "Unknown author".
- Notes could be saved to the wrong channel after switching channels, and unsaved text was lost when the tab refreshed.
- Reloading Discord replaced saved server and channel names with placeholders such as "Server 123456".
- Notes, pins and bookmarks saved in one Discord tab could be erased by another open tab.
- Visiting a server with Auto-Apply could turn PowerTools back on after you had switched it off.
- The dashboard always opened in the top-left corner until it was dragged, and its close button could be swallowed by the header drag handler.
- Focus Mode and Smart Search shortcuts did nothing while the message box was focused.
- Escape in the message picker also reached Discord, which marks the channel as read.
- Media tools listed avatars as media, listed one attachment twice, lost attachments once the message scrolled away, and could bookmark media under the wrong message.
- Link cleaning removed functional parameters (`?ref=` on code hosts, `?tracking=`), rewrote links that had nothing to clean, and dropped punctuation after a link.
- "Open DMs" sent PTB and Canary users to the stable site.
- The privacy badge did not update its blocked count. Muted media removed by Discord was kept in memory.

### Added

- Import for JSON snapshots, with a review step. Existing records are never overwritten.
- Alt+Shift+P opens or closes the dashboard. Arrow keys select Smart Search results. Ctrl+Enter saves notes.
- A second click is required before clearing a library, deleting a workspace or resetting a tool.
- Longer messages stay on screen longer.

### Development

- Update cross-spawn, eslint, minimatch and parse5 to versions without known advisories.
- Add `tests/regression.cjs`.

## 1.6.0 — Reliability and accessibility

- Preserve all 17 dashboard tabs and the existing author, script identity and MIT metadata.
- Validate all core settings when loading, migrating and saving. Reject unknown setting keys and non-finite stored timer/diagnostic numbers.
- Unify storage for all 11 feature data stores. Stop mirroring every successful manager write into Discord local storage; report failures and recover fallback writes without reading stale manager data first.
- Fix shared observer batches dropping new nodes while an idle pass is queued. Include standalone added images/videos, bound queued roots and support Performance+ 2.0 when core Performance+ is off.
- Scope media optimizations to message containers, avoid floating UI descendants and stop changing picture-in-picture behavior.
- Narrow request classifiers to Discord science and Sentry ingestion endpoints; handle URL objects and document sandbox limitations.
- Add no-frame metadata and a reinjection guard; avoid early settings application when the document root is unavailable.
- Add dashboard region labeling, launcher expanded state, connected tab/panel relationships, Escape close, focus restoration, visible focus outlines, reduced-motion UI support and live status announcements.
- Add a downloadable JSON snapshot in Stable, alongside the existing clipboard export.
- Include reproducible syntax/static/DOM checks, a development lockfile and GitHub Actions validation.

## 1.5.4 — Supplied baseline

Overlay Compatibility Rebuild: performance CSS was scoped away from Discord slash-command menus, autocomplete, dialogs and other floating interaction surfaces. This behavior is preserved. The original ZIP remains unchanged.
