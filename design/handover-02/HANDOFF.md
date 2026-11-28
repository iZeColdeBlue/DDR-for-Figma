# Figma Docs Sync: design handoff 02 (Home / Docs list and Settings)

Design state: 28 Nov 2026, style guide v0.9. Designer: Jakob. This is a **follow-up** to handoff 01 (`design/handover/`), which is already implemented. It only covers what changed: the Docs tab (Home) and the Settings tab.

Everything in handoff 01 still applies (global rules, components, tokens, accessibility checklist, data model), **except where this file says otherwise.** If the two conflict, this file wins.

## 0. How to read this folder

| Path | What it is | Use it for |
|---|---|---|
| `HANDOFF.md` | This spec: what changed, states, behaviour, data, open questions | Logic and decisions |
| `screens/NN-name.html` | One static HTML file per screen, 468 × 760. Open in a browser; tabs and buttons link between the screens | Exact layout, spacing, copy, icons (inline SVG) |
| `screens/png/NN-name.png` | Screenshot of the window as it opens | Visual check |
| `screens/png/NN-name-full.png` | Same screen with the scrolling middle fully expanded (only for screens whose content scrolls) | Seeing everything below the fold |
| `../handover/tokens/` | Tokens from handoff 01, unchanged | Build on these, never on raw hex |
| `../handover/reference/` | Banner spec, status colours, failure/success banners from handoff 01 | Copy for the expanded doc details (section 4.4) |

The HTML uses inline styles because it came out of a design canvas. Treat it as a pixel spec, not as code to paste. **Copy is final:** take every visible string word for word, except the two normalisations listed in section 2.

There is no updated clickable prototype for this round. The screen files link to each other, which covers the Docs ↔ Settings tabs and the token / overrides states.

---

## 1. What changes, at a glance

| Before (handoff 01) | Now |
|---|---|
| 13 Home · Docs | **20** (empty), **21** (list with all doc states) |
| 14 Settings (sections "This file" / "On this computer", "Change for everyone", "Override for me", a summary step) | **23** (one page), **24** (replacing the token), **25** (personal overrides opened) |
| 17 Home · local mode | **22** Home with no repository connected (see Q7 for 18) |
| Save buttons in Settings | **Autosave.** No Save / Discard button anywhere in Settings |
| Personal overrides: branch and folder | Personal overrides: **repository, branch and folder**, folded away under "Advanced" |
| Doc status: DONE (amber) / MISSING | Five states in the four status colours, with counts and an expandable detail |
| "Docs folder" | **"Folder"** everywhere in the UI |
| Frame name as plain text | Frame name is a **link that jumps to the frame** on the canvas |
| Download .zip / Sync | **Download all .zip / Sync all** (they always act on every doc) |

## 2. Screen inventory

| # | File | Screen | Notes |
|---|---|---|---|
| 20 | `20-home-docs-empty.html` | Home · Docs, no docs yet | Empty state "No docs yet." with an inline Mark as doc button. **Normalise the footer labels to "Download all .zip" and "Sync all"** (the board still has the old labels). See Q5 for the disabled state with zero docs. |
| 21 | `21-home-docs-list.html` | Home · Docs, list | Info box "This file saves to", four example cards showing the states SYNCED, CONFLICT (1) expanded, ERRORS (2) collapsed, NOT SYNCED. Footer: Mark as doc (full width), then Download all .zip (secondary) and Sync all (primary, amber). |
| 22 | `22-home-no-repository.html` | Home · no repository connected | Info banner "No repository connected" / "Docs are only saved locally, you have to download them." with the in-plugin link **Connect GitHub** → 02 storage choice. Cards: NOT SYNCED, WARNING (1) expanded ("Frame is gone"), ERRORS (2) collapsed. Footer: **Download all .zip is the primary** (amber, `flex: 1.4`), **Sync all is disabled** (`flex: 1`, `title="Connect a repository to sync"`). |
| 23 | `23-settings.html` | Settings | One scrolling page: `### This file` (SHARED), `### Access token` (ONLY YOU), `### Advanced` (ONLY YOU) with "Personal overrides" collapsed, then the open-source line. **No footer** on this tab. |
| 24 | `24-settings-replace-token.html` | Settings · replacing the token | The token card in edit mode (section 5.3). |
| 25 | `25-settings-overrides-open.html` | Settings · personal overrides open | The overrides disclosure expanded (section 5.4). |

Small visual fix: on 25 the word "Advanced" in the heading is rendered in the sans font. Use the mono heading style of 23 (same as "### This file" and "### Access token").

## 3. Components (new or changed)

| Component | Spec |
|---|---|
| **Section heading** | Red Hat Mono 500 18/24 `--text`, the `### ` prefix at 45 % opacity (`aria-hidden`), rendered as `h2`. To the right a **scope tag**: mono 11px 500 uppercase, letter-spacing .14em, `--text` on `--surface-2`, padding 2px 8px, radius 4 ("SHARED", "ONLY YOU"). |
| **Section rhythm** | Sections are separated by **32px gap, no divider lines.** Inside a section 16px. |
| **Doc card** | `--surface`, 1px `--border`, radius 6, padding 16, gap 8. Row 1: file name (13px/500 `--text`, breaks anywhere) left, status (section 4) right, never shrinking. Row 2: frame link left, the Show more / Show less toggle right (only on cards that have issues). Row 3 (only when expanded): the issue banners, 8px apart. |
| **Frame link** | 12px/500 `--secondary`, underlined, followed by the 13px ↗ arrow icon (it leaves the plugin UI and moves the canvas). Text `Frame: <page or parent> / <frame name>`. **Truncates with an ellipsis** on one line when too long; the full text is in `title`. `aria-label="Go to frame <name> on the canvas"`. |
| **Show more / Show less** | A button (`role="button"`, `aria-expanded`, `aria-controls` = id of the details). 12px/500 **`--muted`, no underline**, followed by a 14px chevron (down when collapsed, up when expanded) in `--muted`. Sits **at the top**, on the frame-link row, right-aligned, `flex: none`, so collapsing never needs scrolling. Focus ring as everywhere. |
| **Status label** | 16px icon + mono 11px/500 uppercase label, letter-spacing .14em, in the status colour. Icon shapes as in the status colours spec: success = disc with tick, info = disc with "i", warning = triangle with "!", error = octagon with ×. Navy glyph on the coloured shape. |
| **Disclosure row** (Personal overrides) | Card `--surface`, 1px `--border`, radius 6. Header row 44px, padding 0 12px: label "Personal overrides" 13px/600 `--text` left, chevron 16px right (down = closed, up = open). The whole row is the button: `aria-expanded`, `aria-controls="ov-panel"`. When open, a 1px `--border` line under the header and the panel with padding 16. |
| **Token card** | Section 5.2 / 5.3. |
| **Open-source line** | GitHub mark 16px `--muted`, text 12px `--muted` "This plugin is open source. Want to help?", link "View on GitHub ↗". Centred at the end of the Settings page. The URL is a placeholder: put it in the same config constant as the other external URLs. |

## 4. Docs tab (20, 21, 22)

### 4.1 Header and "This file saves to"
- Title `## Docs (n)` (n = number of docs), "Refresh" link on the right.
- Info box "This file saves to", body = the **effective** target in short form: `owner/repo · branch · folder/`.
  - Branch empty → show the repository's default branch name if known, else leave the branch part out.
  - **Folder empty → leave the folder part out** (don't show `docs/`). The board shows the example with a folder.
  - If any personal override is active, show the effective (overridden) values. See Q6 for marking that.
- The box keeps its size when the list scrolls (`flex: none`).

### 4.2 Doc states

One status per card. If a doc has several issues, the card shows the **most severe** one; the expanded detail lists all of them.

| State | Colour / icon | Label (uppercase via CSS) | When | Expandable |
|---|---|---|---|---|
| Synced | success, tick disc | `Synced` | Last sync succeeded and nothing changed since | no |
| Not synced | info, "i" disc | `Not synced` | New or changed in Figma since the last sync, or no repository is connected | no |
| Warning | warning, triangle | `Warning (n)` | e.g. frame gone, edited in GitHub, duplicated file (see `../handover/reference/fail-2-…`) | yes |
| Conflict | warning, triangle | `Conflict (n)` | Changed in Figma and in GitHub since the last sync | yes |
| Error | error, octagon | `Error (n)` / `Errors (n)` | The last sync of this doc failed | yes |

- Severity order: error > conflict > warning > not synced > synced.
- The count is the number of issues of the shown kind. Word is singular for 1, plural for more (`Conflict (1)`, `Conflicts (2)`, `Warning (1)`, `Warnings (3)`, `Error (1)`, `Errors (2)`).
- Colour is never alone: icon shape + word + colour.

### 4.3 Frame link
Clicking it moves the canvas to the frame: switch to its page if needed, select it and zoom it into view (`figma.currentPage = page`, `figma.currentPage.selection = [node]`, `figma.viewport.scrollAndZoomIntoView([node])`). The UI message goes to the main thread with the node ID. If the frame no longer exists, the card is in the "Frame is gone" warning state: show the frame text in `--muted` without underline and arrow, not as a link (not drawn, proposal).

### 4.4 Show more / details
- Default **collapsed** on load. Expanded state can be kept in memory while the plugin is open; it doesn't need to persist.
- Each issue is one banner in the standard banner style (header strip with title, body text, optional link). Use the titles and texts from `../handover/reference/fail-2-repo-branch-sync.html` and `fail-1-connection-token.html`. The two examples on the boards:
  - Conflict: warning banner **"Changed in both places"** / "This doc changed in Figma and in GitHub since the last sync. Choose which version to keep on the next sync." / link **"Choose version"** (the choose-version flow is not designed yet; Q8).
  - No repository: warning banner **"Frame is gone"** / "Its frame no longer exists. The doc stays in your download until you remove it."
  - The error card (2 errors) is shown collapsed only. Per-doc error banners are not drawn yet: use the header-strip error banner with a title of at most five words and a next step (e.g. map the API failures from `fail-1`, like "Token not accepted" / Replace token, "No connection" / Try again). The file-level "2 of 5 docs didn't sync" banner from `fail-2` can appear above the list after a partial sync.
  - Where the card copy and the reference boards differ (conflict: card "Changed in both places" vs. reference "Changed here and on GitHub"), **the card copy on 21 wins.**
- `aria-live` is not needed on toggle; the banners keep `role="alert"` only when they appear after a sync, not when the user expands them (use `role="group"` with `aria-labelledby` on the details then).

### 4.5 Footer
- **Mark as doc** (secondary, full width, 44px) on top, then a row with **Download all .zip** and **Sync all**.
- With a repository: Sync all is the primary (`flex: 1.4`), Download all .zip secondary (`flex: 1`).
- Without a repository (22): Download all .zip is the primary (`flex: 1.4`), Sync all disabled (`flex: 1`, disabled style, `aria-disabled`, out of the tab order, `title="Connect a repository to sync"`).
- Both actions always cover **all** docs of the file. There is no per-doc sync or download.
- Syncing state is not designed: same pattern as "Testing…" in handoff 01 (label "Syncing…", spinning icon, `aria-busy`, no double clicks). After the sync the cards update to their new states.

## 5. Settings tab (23, 24, 25)

### 5.1 Autosave (decided)
**Every setting is saved as soon as it changes.** There are no Save / Discard buttons and no footer on the Settings tab.
- Text fields save on **blur** and on **Enter**, not on every keystroke.
- Repository link is required: if it is emptied or not a valid GitHub repository link, show the field error under it (error style from handoff 01), **keep the last valid value**, and don't save.
- After a change of the shared file settings (repository, branch, folder), run the same access check as "Test connection" in the background. If it fails, show the matching banner from `fail-1` / `fail-2` directly under the "This file" section.
- Save feedback isn't designed. See Q4.
- Changes to "This file" are written to the file's pluginData and apply to everyone who opens the file (the text under the heading says so).

### 5.2 This file (SHARED)
- Repository link `*` (required), value in mono, e.g. `github.com/your-name/design-docs`.
- Branch (optional), helper "Empty saves to the repository’s default branch."
- **Folder** (optional), helper "Empty saves straight into the repository, without a folder." Empty folder = files go into the repository root. (Handoff 01 said "default `docs`" for the setup screen; that default stays for onboarding, but an empty value is now valid and means root.)

### 5.3 Access token (ONLY YOU)
**Normal (23):** card `--surface`, 1px `--border`, radius 6, padding 16, gap 16.
- Row 1: "Expires in N days" (12px `--muted`) left, status right. Valid = success tick disc + `VALID` in `--success` (no longer amber). For expiring / expired / rejected use the warning / error status and the banners from `fail-1`.
- Row 2: the masked token on its own line, **full width**, mono 12px, one line, overflow hidden: as many `•` as fit, ending in the **last 4 characters** (`…3f2a`). `aria-label="Token ending in 3f2a"`.
- Row 3: link "How do I create a token? ↗" left (external), secondary 36px button **Replace token** (key icon) right.

**Replacing (24):** same card, same row 1. Row 2 becomes the field **New fine-grained token `*`** (`type="password"`, placeholder `github_pat_…`) with the helper "Needs Contents: Read and write on owner/repo." Row 3: the link stays left; right are **Cancel** (secondary 36px) and **Test token** (36px, disabled until the field has a trimmed value, then primary amber).
- Focus moves into the new field when the card opens.
- Test token: test the new token against the effective repository. Success → store it in clientStorage (replaces the old one), card goes back to the normal state with the new expiry. Failure → keep the old token, show the field error / banner from `fail-1` inside the card, stay in edit mode.
- Cancel and Esc discard the input and return to the normal state; focus returns to Replace token.
- This is the one place in Settings where an explicit action is needed, because a token must be tested before it is saved.

### 5.4 Advanced → Personal overrides (ONLY YOU)
**Pattern decided:** inline disclosure (the separate-page variant is dropped).
- Closed by default (23). Opening (25) shows:
  - Text 13px `--muted`: "Overrides replace the file settings for you only. You save to your own repository, branch or folder, and your team keeps saving to the file settings. Leave a field empty to use the file setting."
  - Fields **Repository link**, **Branch**, **Folder**, all (optional). The placeholder shows the file value plus "(from file)", e.g. `docs (from file)`. In the example only Branch is set (`my-drafts`).
- Effective value per field = override if non-empty, else the file value.
- Saving: see **Q1**. The boards show no Save button, but Jakob noted that overrides may need an explicit save because they switch where docs go.
- The word "override" appears only here.

### 5.5 End of page
The open-source line (section 3). Page scrolls under the tabs; nothing is fixed at the bottom.

## 6. Data model (changes)

| Data | Scope | Storage | Change |
|---|---|---|---|
| Repository, branch, folder | Per file, shared | `figma.root.setPluginData` | Folder may now be empty (= repo root) |
| Personal overrides: **repository**, branch, folder | Per user, per file | `figma.clientStorage`, keyed by file ID | **Repository is new** |
| Token | Per user, this computer | `figma.clientStorage` | Unchanged; store the expiry date with it for "Expires in N days" |
| Doc sync state per doc (last synced hash/SHA, issues list) | Per file | pluginData on the doc's frame or root | Needed for the five states and counts |

## 7. Accessibility additions
- Section headings are `h2`; the `###` / `##` prefixes are `aria-hidden`.
- Show more / Show less and the Personal overrides row: real buttons with `aria-expanded` and `aria-controls`; keyboard Enter/Space.
- Truncated frame names: full text in `title` and in the `aria-label`.
- Disabled Sync all and Test token: `aria-disabled`, out of the tab order, never only opacity.
- Field errors from autosave are tied to the field with `aria-describedby` and announced (`role="alert"` on the error text).

## 8. Open questions: ask Jakob, don't guess

- **Q1, saving personal overrides.** Boards show no button. Recommendation: a **Save overrides** button (36px, disabled until something changed) at the bottom of the open panel, because switching to another repository should be a deliberate step; everything else autosaves. Alternative: autosave like the rest.
- **Q2, branch that doesn't exist yet.** With autosave, a typo creates a new branch on the next sync. Recommendation: on blur, check whether the branch exists; if not, show the existing info banner "Branch will be created" from `fail-2` under the field.
- **Q3, changing the shared repository.** Autosave means one teammate can move the whole file to another repository on blur. Recommendation: keep autosave but show the background access check result immediately (5.1). Confirm.
- **Q4, autosave feedback.** Nothing is drawn. Recommendation: a small muted "Saved" with a tick next to the field label for ~2 s, `aria-live="polite"`.
- **Q5, zero docs (20).** Recommendation: Download all .zip and Sync all disabled while the list is empty.
- **Q6, overrides on the Home box.** Should "This file saves to" mark that an override is active (e.g. "(your override)" after the value)? Recommendation: yes.
- **Q7, local mode with a folder (18).** Does 22 replace both 17 and 18, or does 18 keep its folder banner on top of the new card list and footer? Recommendation: 22 replaces 17; 18 keeps its banner text but uses the new cards and footer.
- **Q8, "Choose version".** The conflict resolution flow isn't designed. Build the link as a stub and report it.
- **Q9, frame gone.** Frame text not as a link when the frame is gone (4.3) is a proposal, not drawn.
- Carry-over from handoff 01 if still open: Q1 local folder feasibility, Q4 notice frequency.

## 9. Out of scope / don't implement
- The separate overrides page (canvas boards SB-01, SB-02) and the older Settings layout (board S-03 / old screen 14).
- The old board `M-02-docs-list` (the list with DONE / MISSING): use `21` only.
- Any per-doc sync or per-doc download.

## 10. Done when
- [ ] Screens 20–25 match `screens/png/` (and the `-full` PNGs) at 468 × 760, with the two normalisations from section 2.
- [ ] Settings autosaves (5.1); no Save / Discard footer; token replace flow works with Test token / Cancel.
- [ ] Doc cards show the five states with correct colour, icon, word and count; Show more / Show less works at the top of the card.
- [ ] Frame links select and zoom to the frame, and truncate when long.
- [ ] Sync all / Download all .zip act on all docs; Sync all disabled without a repository.
- [ ] Personal overrides include the repository, and the effective values are used for sync and shown on Home.
- [ ] Old screens 13, 14 and 17 are replaced; nothing from section 9 is built.
- [ ] Open questions Q1–Q9 are answered by Jakob, or the deviation is listed in the PR.
