# Figma Docs Sync: design handoff 04 (Docs tab: New doc, doc builder, doc cards)

Design state: 30 Nov 2026, style guide v1.0. Designer: Jakob. Follows handoff 01 (`design/handover/`), 02 (`design/handover-02/`) and 03 (`design/handover-03/`). Everything there still applies unless this file says otherwise. If they conflict, this file wins.

This round turns the Docs tab into a small **doc builder**:
- **New doc** creates a ready-made doc frame on the canvas, with placeholders, from a short form.
- A doc is built from three simple **section types**: Table, Screen and Text. The plugin tags them and exports them to Markdown.
- **Doc cards** show the description and, behind Show more, the details that were filled in. **Edit details** reopens the form.
- The Docs **header and footer** are reworked: Refresh icon, Download all link, New doc next to Mark as doc, and Sync all as the main action.

> **Not in this round: templates.** No "Save as template", no "My templates" in the Start from list, no template config file. There is also no "Add screen" panel. These exist on the design canvas (D5, D7) as later ideas. The exported screens already have them removed. Don't build them, and don't add data for them.

## 0. How to read this folder

| Path | What it is | Use it for |
|---|---|---|
| `HANDOFF.md` | This spec: behaviour, states, canvas output, data, open questions | Logic and decisions |
| `PROMPT.md` | Starter message for Claude Code | First message |
| `screens/NN-name.html` | One static HTML file per screen, 468 × 760; open in a browser | Exact layout, spacing, copy, icons (inline SVG) |
| `screens/png/` | Screenshot of each screen (2×); `-full.png` = scrolling middle fully expanded | Visual check |
| `reference/doc-on-canvas-and-markdown.html` (+ `.png`) | What New doc builds on the canvas and the Markdown it becomes | Canvas output and export (schematic, **not final sizes**) |
| `../handover/tokens/` | Tokens from handoff 01, unchanged | Build on these, never on raw hex |

The HTML uses inline styles because it comes from a design canvas. Treat it as a pixel spec, not code to paste. **Copy is final**: take every visible string word for word, except where section 2 says otherwise. The screen files link to each other (New doc, Show more, Edit details, Cancel), but they are not a prototype.

## 1. What's new, at a glance

| Area | Before (handoff 02) | Now |
|---|---|---|
| Docs header | `## Docs (n)` + "Refresh" text link | `## Docs (n)`, then **Download all** (text link, repository only) and a **Refresh icon button** |
| Docs footer | Mark as doc (full width), then Download all .zip + Sync all | Row 1: **New doc** + **Mark as doc** (both outlined). Row 2: **Sync all** (primary, full width) |
| Footer, no repository | Download all .zip primary, Sync all disabled | Sync all is **replaced** by **Download all .zip** (primary, full width); no Download all link in the header |
| Mark as doc | Always enabled | Enabled only while a frame is selected; changes the button sizes (4.2) |
| Doc card | File name, status, frame link; Show more only with issues | + **description** (2 lines max) above the frame link; **Show more on every card**; opened card shows the filled details read-only + **Edit details** |
| New screens | — | **New doc** form, **Edit details** form |
| Canvas output | Marked frames only | New doc **builds a doc frame** with Table, Screen and Text sections (5) |

## 2. Screen inventory

| # | File | Screen | Notes |
|---|---|---|---|
| 40 | `40-docs-nothing-selected.html` | Docs, repository connected, nothing selected | New doc wider, Mark as doc disabled. Card 1 has a description. |
| 41 | `41-docs-frame-selected.html` | Docs, a frame selected | New doc and Mark as doc the same width, both enabled. |
| 42 | `42-docs-no-repository.html` | Docs, no repository | Footer: Download all .zip (primary). No Download all link in the header. |
| 43 | `43-docs-details-open.html` | Docs, card 1 opened | Related issue, What, Why, then **Edit details**. Scrolls; see `-full.png`. |
| 44 | `44-new-doc-empty.html` | New doc, empty | Create doc disabled until there is a title. |
| 45 | `45-new-doc-filled.html` | New doc, filled | Additional information collapsed. |
| 46 | `46-new-doc-additional-info.html` | New doc, Additional information open | Shown scrolled down 410px; `-full.png` shows the whole form. |
| 47 | `47-new-doc-start-from.html` | New doc, Start from list open | Two options: Standard, Blank. |
| 48 | `48-edit-details.html` | Edit details | Title filled in from the doc; no Start from; Cancel + Save changes. |

Changes made only in this export (the canvas boards still show the old version):
- **47:** the "My template / Handover default" option is removed (templates are out of scope).
- **Reference:** the empty screen slot reads "Place a screen here, or leave it empty." (the board says "Select a frame and set it here…", which needs the Add screen panel that is out of scope).
- **42:** the board leaves out the **Connect GitHub** link in the "No repository connected" box. Keep the link from handoff 02 (screen 22).
- The Docs tab's `### Quick notes (n)` section from handoff 03 is not drawn on 40–43. It stays below the docs list as before.

## 3. Components (new or changed)

| Component | Spec |
|---|---|
| **Icon button** (Refresh) | 32 × 32 hit area, no border, no fill, 16px refresh icon (circular arrow) in `--text`, radius 4. `button` with `aria-label="Refresh docs"` and `title="Refresh"`. Hover: `--surface-2` fill. Focus ring as everywhere. While refreshing: the icon spins, `aria-busy="true"`, no double clicks. |
| **Header text link** (Download all) | Same as the in-plugin links of handoff 02: 13px/500 `--secondary`, underlined. 12px gap before the icon button. |
| **Footer pair** (New doc, Mark as doc) | Both secondary (outlined), 44px, 12px apart, icons file-plus and tag. Widths: see 4.2. Disabled style from handoff 01 (`aria-disabled`, out of the tab order, reason in `title`). |
| **Textarea** | Same look as text inputs (handoff 01), 76px high (3 lines + padding), resizes vertically only. Placeholder in `--muted`. |
| **Select button + listbox** (Start from) | 36px button with value and chevron, opens a listbox below (`--surface-2`, 1px `--muted`, radius 6, padding 4). Options 36px: tick + name (13px/500) left, short description (12px `--muted`) right; selected option on `--surface`. Pattern: `aria-haspopup="listbox"`, `aria-expanded`; options `role="option"` + `aria-selected`; arrow keys, Enter, Escape closes and returns focus. |
| **Disclosure block** (Additional information) | `--surface`, 1px `--border`, radius 6, padding 12. Header: label 13px/600 + "(optional)" in mono `--muted`, sub line 12px `--muted`, chevron right. Whole header is a `button` (`aria-expanded`, `aria-controls`). Collapsed by default. Inputs inside keep the standard input style. |
| **Detail row** (opened card) | Label: mono 11px/500 uppercase, letter-spacing .14em, `--muted`. Value: 12/18 `--text`, line breaks kept. Related issue value is a link (`--secondary`, underlined, breaks anywhere). 12px between rows. |

## 4. Docs tab

### 4.1 Header
- `## Docs (n)` left. Right, in this order: **Download all** (link), **Refresh** (icon button).
- **Download all** downloads the same .zip as "Download all .zip" (all docs of the file, with their images). Shown **only when a repository is connected**.
- **Refresh** does what the old Refresh link did (re-read docs and their states). See Q-C8.
- The "This file saves to" box (or "No repository connected" box with Connect GitHub) is unchanged from handoff 02.

### 4.2 Footer
Two rows, 16px apart, padding 16px 20px, `--border` line on top (as before).

**Row 1: New doc + Mark as doc** (both secondary, outlined):

| Selection on the canvas | New doc | Mark as doc |
|---|---|---|
| Nothing (or nothing markable) selected (40) | Enabled, **wider** (`flex: 1.4`) | **Disabled** (`flex: 1`), `title="Select a frame on the canvas first"` |
| A markable frame selected (41) | Enabled, `flex: 1` | **Enabled**, `flex: 1` (same width) |

- "Markable" uses the same check Mark as doc already uses (handoff 01). The button follows the selection live (`selectionchange` → message to the UI). See Q-C7.
- Proposal: if the selected frame is already a doc, keep Mark as doc disabled with `title="This frame is already a doc"`.
- New doc is always enabled. It does not use the selection.

**Row 2:**
- Repository connected: **Sync all**, primary (amber), full width, sync icon. Behaviour as in handoff 02 4.5 (all docs, "Syncing…" state).
- No repository (42): **Download all .zip** in the same place, primary, full width, download icon. There is no disabled Sync all any more.

### 4.3 Doc card
Order inside the card: file name + status (row 1), **description** (if any), frame link + Show more (row 2), opened content.
- **Description:** the doc's description, 12/18 `--muted`, at most 2 lines (`-webkit-line-clamp: 2`), full text in `title`. No description → no line.
- **Show more / Show less** is on **every** card now (handoff 02 had it only on cards with issues). Same look and position as handoff 02.
- **Opened content**, top to bottom, 12px apart:
  1. Issue banners from handoff 02 4.4 (if the doc has issues).
  2. Detail rows for the details that are filled in, in this order: **Related issue**, **What are we changing?**, **Why are we changing it?** Empty details are not shown.
  3. If no detail is filled in: "Nothing added yet." (12px `--muted`).
  4. Button **Edit details** (secondary, 32px high, hugs its label, left-aligned) → opens 48 for this doc. If nothing is filled in, the label is **Add details**.
- Details are read-only in the card, never in input fields.
- The description is not repeated in the opened content (it is already above).
- Expanded state: as handoff 02 (kept in memory while the plugin is open).

## 5. New doc and Edit details

### 5.1 New doc (44–47)
Opens from the New doc button. Replaces the Docs list (tabs stay). Footer: **Cancel** (secondary, `flex: 1`) + **Create doc** (primary, `flex: 1.4`).

| Field | Type | Rules |
|---|---|---|
| **Title** `*` | Text input | Required. Helper "Becomes the file name and the heading." Create doc is disabled (`title="Add a title first"`) while the trimmed value is empty. |
| **Description** (optional) | Textarea | Goes under the title in the frame and the file. |
| **Related issue** (optional) | Text input, mono | Helper "Added as a row in the table." No validation this round (Q-D6). |
| **Start from** | Select (5.3) | **Standard** (default) or **Blank**. Helper as on 44. |
| **Additional information** (optional) | Disclosure, collapsed | Two textareas: **What are we changing?** and **Why are we changing it?**, helper "Markdown works: start a line with 1. for a numbered list or - for bullets." under the first. |

**Create doc:**
1. Builds the doc frame (section 6) on the current page, in free space to the right of the existing top-level nodes, aligned to their top.
2. Marks it as a doc (same mechanism as Mark as doc, so it is listed, synced and exported like any doc), status **Not synced**.
3. Selects it and zooms to it (`scrollAndZoomIntoView`).
4. Returns to the Docs list and announces "Doc created" in the `aria-live="polite"` region.

**Cancel** returns to the Docs list without changes. Escape does the same when no listbox is open. Unsaved input is dropped without asking (short form).

**Markdown in the fields (assumed, Q-D1):** plain pass-through. What the designer types ("1. …", "- …") is written to the canvas text as typed and goes to the `.md` unchanged. No real Figma list formatting, no preview.

### 5.2 Edit details (48)
Opens from Edit details / Add details on a card. Same form as New doc, with these differences:
- Heading `## Edit details`, intro "Change the details of this doc or add new ones."
- **Title** is filled in from the doc; helper "Filled in from the doc. Becomes the file name and the heading."
- The other fields are filled in with the doc's current details. If any What/Why is filled in, the Additional information block starts open.
- **No Start from** (the frame already exists).
- Footer: **Cancel** + **Save changes** (primary). Save changes is disabled while the title is empty or nothing has changed.
- Save writes the changes to the doc (section 7), returns to the Docs list with that card still open, and announces "Details saved".

### 5.3 Start from (layouts)

| Layout | Builds |
|---|---|
| **Standard** (default) | Title, description, **Table**, **Screen**, **Text**, all with placeholders where nothing was entered. |
| **Blank** | Title and description only. Plus, if entered: the related issue as a Table section, What/Why as Text sections. |

## 6. The doc frame on the canvas

See `reference/doc-on-canvas-and-markdown.html`. It is **schematic**: the dashed outlines and the black "Table / Screen / Text" tags explain the structure and are not drawn by the plugin (Q-D3).

### 6.1 Structure
- **Doc frame:** top-level frame named after the title, vertical auto layout, white fill, hugs its height. Proposal: width 1200, padding 64, gap 48.
- Inside, top to bottom:
  1. **Title** text (from Title).
  2. **Description** text (only if entered).
  3. **Sections**, each a child frame with vertical auto layout, in the order of the layout.
- Proposed type (adjust to the export's size rule, Q-C4): title Red Hat Mono SemiBold 40, section headings Red Hat Mono SemiBold 24, body and table IBM Plex Sans Regular 16, all `#0D1321` on white. Sizes must keep title > section heading > body, because the export reads heading levels from text size.

### 6.2 Section types

| Type | On the canvas | In Markdown |
|---|---|---|
| **Table** | A table with a header row **Link · URL**. Rows: **Issue** · the related issue (or `[ISSUE URL]`), **Prototype** · `[PROTOTYPE URL]`. Rows are duplicated on the canvas to add more. | A Markdown table, same rows. |
| **Screen** | Left: a **screen slot** (frame, dashed placeholder with "Screen / Place a screen here, or leave it empty." while empty). Right: an **annotation column** (placeholder "Annotations appear here" while empty). | The slot content as an image, then the annotations as a numbered list (6.4). |
| **Text** | A heading and free text. | `## heading`, then the text as typed. |

Standard with entered details: the Table gets the issue row; each filled What/Why becomes its own Text section with the question as its heading. If neither is filled, Standard adds one placeholder Text section (`[Heading]` / `[Text]`).

There is no Flow section: a flow is several duplicated Screen sections.

### 6.3 Tracking
- Each section frame gets pluginData `docSection = {"type": "table"|"screen"|"text", "id": "<uuid>"}` and a visible layer name `Table · section`, `Screen · section`, `Text · section`. pluginData is the source of truth; the name is the fallback (e.g. after a copy-paste across files) and a hint for people.
- Placeholder nodes get pluginData `placeholder = "<original text>"`. A node is still a placeholder while its text equals that value (or, for the slot, while it holds only its hint).
- People can duplicate, reorder and delete sections freely. A duplicated section keeps its type; give it a new id when the plugin sees a duplicate id.
- Detail layers get a role in pluginData (`docRole = "title" | "description" | "issue-row" | "what" | "why"`) so Edit details and the card can find them (section 7).

### 6.4 Screen slot and annotations
- **This round, the slot is filled by hand**: the designer places a copy of a screen (or an image) inside the slot frame. The plugin has no "set screen" action yet (Q-D2). When the slot has content, the hint is hidden.
- When the Annotation feature (handoff 03) is used on an object **inside a Screen section's slot**, the annotation card goes into that section's **annotation column** (auto layout, in number order) instead of free on the canvas. Outline and number tab are drawn as in handoff 03.

### 6.5 Export to Markdown
Export stays one-way, Figma → Markdown, and extends the current export (Q-C4):
- Walk the doc frame top to bottom (auto-layout order). Title → `# Title`, description → paragraph.
- **Sections that are completely placeholder** (every placeholder untouched, or an empty slot) are **left out** of the file (assumed, Q-D4).
- Table → Markdown table. Proposal: rows whose URL cell is still a placeholder are dropped (the reference still shows `[PROTOTYPE URL]` in the file, Q-D5).
- Screen with content → `![<doc title> screen <n>](images/<doc-slug>/screen-<n>.png)`, then the annotations whose object is in this slot, as a numbered list in number order: `1. **Title**: text`. The image is the slot exported as PNG at 2×, written to the repo on sync, next to the doc (path to confirm, Q-C5). For Download all .zip, the images go into the zip with the same paths.
- Text → `## Heading`, then the body as typed.
- Anything else the designer added inside the doc frame is exported by the existing rules.

## 7. Details: where they live

- **The canvas is the source of truth.** Details live in the tagged layers of the doc frame (`docRole`, 6.3). The card and Edit details read them from there, so an edit on the canvas shows up in the plugin. See Q-C6.
- **Edit details → Save** writes into those layers:
  - Title: renames the doc frame and the title text. The file name follows on the next sync (Q-D7).
  - Description: updates the description text; creates it under the title if missing; removes it if emptied.
  - Related issue: updates the Issue row of the first Table section; creates a Table section with that row if there is none; clears the URL back to `[ISSUE URL]` if emptied.
  - What / Why: updates the matching Text section; appends a new Text section at the end of the frame if missing; leaves an existing section alone if the field is emptied (it may hold more than the panel shows) (Q-D8).
- **Docs made with Mark as doc** have no tagged layers. Their details are stored in the frame's pluginData (`docDetails` JSON) and added to the Markdown: description under the title, the issue as a `| Issue | url |` table, What/Why as `##` sections at the end (Q-D9). The plugin doesn't change the frame's design.

## 8. Data

| Data | Scope | Storage |
|---|---|---|
| Section type and id | Per section | pluginData `docSection` on the section frame |
| Placeholder original text | Per placeholder node | pluginData `placeholder` |
| Detail role | Per detail layer | pluginData `docRole` |
| Details of a Mark-as-doc doc | Per doc | pluginData `docDetails` on the doc frame |
| Card expanded state | Per session | In memory |
| Last used Start from layout | — | Not stored; always Standard |

## 9. Accessibility additions
- Refresh: real `button`, accessible name "Refresh docs", `aria-busy` while running.
- Mark as doc disabled: `aria-disabled`, out of the tab order, reason in `title`. When it becomes enabled, don't move focus.
- Create doc / Save changes disabled: `aria-disabled` + `title` with the reason.
- Title field: `required`, `aria-required`, helper linked with `aria-describedby`. The `*` is `aria-hidden`.
- Start from: listbox pattern (section 3). Additional information: disclosure button with `aria-expanded`.
- Results ("Doc created", "Details saved") go to the existing `aria-live="polite"` region.
- Detail rows in the opened card: `role="group"` with `aria-labelledby` on the card name, as the issue details in handoff 02.

## 10. Later, don't build now
- **Templates**: Save as template, "My templates" in Start from, shared templates in the repo (`.handover/templates.md`).
- **Configurable fields and section types** from a configuration file in the repository (see Q-C1–Q-C3; think about it, don't build).
- **Add screen** panel: set a frame into a slot as a copy, and **Refresh** it when the design changes.
- More section types (before and after, tokens and styles, open questions); people involved.
- The **Guide** (walking through a doc's sections with prompts, one at a time).
- Real list formatting in Figma for Markdown lists; AI filling in sections.

## 11. Open questions

### For Jakob: ask, don't guess
- Q-D1: Markdown in the fields: plain pass-through (assumed), or real list formatting in Figma from the start? *(concept Q-G16)*
- Q-D2: The screen slot is filled by hand this round. OK, or is a minimal "Set selected frame" action needed now?
- Q-D3: Should the sections carry a small visible label on the canvas (like the reference's tags), or only the layer name? (Recommended: layer name only.)
- Q-D4: Are sections that still hold only placeholders left out of the Markdown? (Assumed yes.) *(Q-G18)*
- Q-D5: Table rows whose URL is still a placeholder: dropped from the file (recommended) or kept as in the reference?
- Q-D6: Related issue stays optional with no validation? *(Q-G20)*
- Q-D7: Changing the title renames the file. On the next sync, move the old file in the repo (recommended) or leave it and write a new one?
- Q-D8: Emptying What/Why in Edit details: leave the Text section on the canvas (assumed) or delete it?
- Q-D9: Details for docs made with Mark as doc: stored in pluginData and added to the Markdown without touching the frame (assumed). OK?
- Q-D10: Is the tooltip enough to explain why Mark as doc is disabled, or do we need a short line in the panel? *(Q-G23)*
- Q-D11: Layout names "Standard" and "Blank", and the label "Start from": final? *(Q-G17)*

### For the coding agent: answer in the PR
- Q-C4: How exactly does the current export turn a frame into Markdown (text layers in order, heading levels by text size, thresholds)? Sections and the proposed type sizes have to fit it.
- Q-C5: Where do PNGs go in the repo and how are they named? Proposal: `images/<doc-slug>/screen-<n>.png` next to the doc.
- Q-C6: Reading details from tagged layers (7): any problem with performance or with copy-pasted frames that keep old pluginData?
- Q-C7: Live selection for Mark as doc: confirm `selectionchange` is enough, and what counts as markable (one frame only, not already a doc, not a frame inside a doc).
- Q-C8: What does Refresh re-read (docs and states only, or also frame names and the repository), and does it need a loading state longer than the spinning icon?
- Q-C9: Is the header Download all exactly the same function as Download all .zip (all docs, unsynced ones included, with images)? Is Sync all one commit or one per doc?
- For later, no build: Q-C1: Could extra fields and section types come from a config file in the repo (e.g. next to `.handover/templates.md`), fetched on sync or when New doc opens? What would it hold? Q-C2: How would the plugin build a frame from it, and what happens when it is missing or changes? Q-C3: Who may change it, and does a change affect existing docs?

## 12. Done when
- [ ] Docs tab matches 40–43 (PNG check at 468 × 760), including the Quick notes section from handoff 03 below the list and the Connect GitHub link on 42.
- [ ] Footer: New doc / Mark as doc change width and state with the selection; Sync all is primary; without a repository it becomes Download all .zip and the header link disappears.
- [ ] Refresh is an icon button; Download all link works with a repository.
- [ ] Cards: description, Show more on every card, details read-only, Edit details / Add details.
- [ ] New doc matches 44–47; Create doc builds the Standard or Blank frame with tagged sections and placeholders, marks it as a doc, selects and zooms to it.
- [ ] Edit details matches 48 and writes back as in section 7.
- [ ] Export: placeholder-only sections are left out; tables, screens (image + numbered annotations) and text sections come out as in the reference; images go to the repo and the zip.
- [ ] Annotating inside a Screen slot puts the card into that section's annotation column.
- [ ] No template, Add screen or config-file UI or data anywhere.
- [ ] Open questions answered by Jakob or listed as deviations in the PR.
