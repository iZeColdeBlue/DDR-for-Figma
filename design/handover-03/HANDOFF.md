# Figma Docs Sync: design handoff 03 (Companion tab: Flow, Annotation, Quick notes)

Design state: 29 Nov 2026, style guide v1.0. Designer: Jakob. Follows handoff 01 (`design/handover/`, onboarding) and handoff 02 (`design/handover-02/`, Docs and Settings), both implemented. Everything there still applies unless this file says otherwise. If they conflict, this file wins.

This round adds a third tab, **Companion**, with three features: **Flow** (connect screens with arrows), **Annotation** (numbered annotations on the canvas) and **Quick notes** (a scratchpad that turns into annotations). It also adds a Quick notes section to the Docs tab.

> **Not in this round: linking a quick note to a frame.** No "Link to" switch, no "Link to frame" button, no "LINKED TO" frame dropdown. Those exist on the design canvas as a later idea (section 7). The exported screens here already have them removed. Don't build them, and don't add data fields for them yet.

## 0. How to read this folder

| Path | What it is | Use it for |
|---|---|---|
| `HANDOFF.md` | This spec: features, behaviour, states, data, constraints, open questions | Logic and decisions |
| `screens/NN-name.html` | One static HTML file per screen, 468 × 760; open in a browser | Exact layout, spacing, copy, icons (inline SVG) |
| `screens/png/` | Screenshot of each screen; `-full.png` = scrolling middle fully expanded | Visual check |
| `reference/switch.html` | The new Switch component, all states | Building the switch |
| `reference/annotation-on-canvas.html` | The four annotation steps and a schematic of what the plugin draws on the Figma canvas | What Annotation produces on the canvas (schematic, not final sizes) |
| `../handover/tokens/` | Tokens from handoff 01, unchanged | Build on these, never on raw hex (the six annotation colours in 4.3 are the one exception, see there) |

The HTML uses inline styles because it comes from a design canvas. Treat it as a pixel spec, not code to paste. **Copy is final:** take every visible string word for word, except where section 2 says otherwise.

No clickable prototype this round; the tabs in the screen files link to each other.

## 1. What's new, at a glance

| Area | Change |
|---|---|
| Tab bar | Three tabs: **Docs · Companion · Settings** (was Docs · Settings). Same segmented style, 32px. |
| Companion tab | New. `## Companion` heading, then three collapsible cards: **Flow**, **Annotation**, **Quick note**, then the `### Quick notes (n)` list. |
| Docs tab | New collapsible section `### Quick notes (n)` below the docs list / empty state. |
| Components | New: **Switch**, **Collapsible card**, **Colour swatch picker**, **Note card**. |
| Canvas output | The plugin now draws on the Figma canvas: arrows (Flow), outline + number tab + annotation card (Annotation). |

## 2. Screen inventory

| # | File | Screen | Notes |
|---|---|---|---|
| 30 | `30-companion-cards-open.html` | Companion, all three cards open | Flow (Auto connect on), Annotation (Yellow selected), Quick note. Scrolls; see `-full.png`. |
| 31 | `31-companion-quick-note-open.html` | Companion, Flow and Annotation collapsed, Quick note open | Shows the collapsed card header (title + chevron down). |
| 32 | `32-companion-quick-notes-nothing-selected.html` | Quick notes list, nothing selected on the canvas | Note card = date/time + text only. |
| 33 | `33-companion-quick-notes-object-selected.html` | Quick notes list, an object selected on the canvas | Every note card shows **Add as annotation** (full width). |
| 34 | `34-docs-with-quick-notes-open.html` | Docs tab with the Quick notes section open | Read-only list, no actions on the note cards. |
| 35 | `35-docs-with-quick-notes-closed.html` | Docs tab with the Quick notes section collapsed | |

Changes made only in this export (the canvas boards still show the old version):
- The **frame-linking UI is removed** from 30, 31, 33 and 34 (see the note above).
- On 34 and 35 the tab bar has **three tabs** and the footer reads **Download all .zip / Sync all**, as decided in handoff 02.
- The Quick note card description is Jakob's draft. Suggested final wording (Q-N0): "Quick notes stay in the plugin, not on the canvas. You can find them in Docs and add them as annotations later."
- Boards 32 and 33 show the list on its own. In the build, the list sits **below the Quick note card** in the Companion tab (Q-N6).

## 3. Components

| Component | Spec |
|---|---|
| **Collapsible card** | `--surface`, 1px `--border`, radius 6, padding 12, gap 12. Header row: title in Red Hat Mono 500 15px `--text` left, 16px chevron `--muted` right (up = open, down = closed). The whole header is a `button` with `aria-expanded` and `aria-controls`. Below the header: description 12/18 `--muted`, then the content. Collapsed = header only. Open/closed state per card is remembered per user (clientStorage). Default: all open on first use. |
| **Switch** (`reference/switch.html`) | `button role="switch" aria-checked`, 36 × 20 track, radius full, 14px thumb. **On:** track and border `--accent` (amber #F5B83D), thumb `--on-accent` (navy) on the right. **Off:** track `--surface-2`, 1px border `--muted`, thumb `--muted` on the left. **Disabled:** track `--surface-2`, border `--border`, no amber, `aria-disabled`, out of the tab order. **Focus:** standard 2px amber ring, 3px offset. Thumb position always shows the state too (colour is never the only signal). Label next to it is clickable and is the accessible name (`aria-labelledby`). Space/Enter toggles. |
| **Colour swatch picker** | `role="radiogroup"` labelled by "Color". Six 24px circles in 32px hit areas, 8px apart. Each swatch is `role="radio"` with `aria-label` = colour name and the name as `title`. Selected: 2px ring `--text` with a 2px `--surface` gap + navy tick inside. Arrow keys move the selection (roving tabindex). |
| **Note card** | `--surface-2` fill, 1px `--border`, radius 6, padding 12. Date/time in Red Hat Mono 11px, letter-spacing .14em, `--muted` (`29.11.2026 - 10:37`); note text 13/20 `--text`. Optional action below: **Add as annotation** (secondary button, 36px, full card width). |
| **Section list heading** | `### Quick notes (n)` in mono with the `###` prefix at 45% opacity, chevron on the right, works like the collapsible card header (button, `aria-expanded`). |
| Buttons | Card actions are secondary buttons, 36px, full card width (Connect, Create annotation, Save note, Add as annotation). Disabled = the disabled style from handoff 01. |

## 4. Companion features

### 4.1 Flow: connect screens with arrows
**UI:** card "Flow", description "Connect screens with arrows to show the flow. Select two frames and press Connect, or turn on Auto connect." Switch **Auto connect** with the hint "(shift + click)". Button **Connect**.

**Behaviour:**
1. **Connect button:** enabled only when exactly two frames are selected (Q-F1 for more than two). Click → arrow from the frame selected first to the second.
2. **Auto connect (switch on):** with one frame selected, shift-clicking another frame connects the previous frame to the new one. Each further shift-click chains on (A → B, then B → C …). Switch off → shift-click is normal Figma multi-select and nothing is drawn. Both ways can be used side by side. The switch state is saved per user (clientStorage).

**Arrow:** from start frame to end frame, arrowhead at the end, attached to the closest pair of sides (e.g. right side of A to left side of B when B is to the right). Drawn on the canvas, outside the frames. One default style for now; colour and style options come later.

**Technical constraint (important):** `figma.createConnector()` only works in FigJam files; in Figma Design files (where this plugin runs) the API refuses it, and Figma removed the old clone-a-connector workaround in 2025. So:
- Draw the plugin's **own** arrow (vector line + arrowhead), grouped and named (e.g. `Flow · A → B`).
- Store the start and end frame IDs on it (pluginData).
- Re-route it when a connected frame moves or resizes (`documentchange` while the plugin is open, plus a re-route pass when the plugin opens).
- If a connected frame is deleted, remove the arrow (or ask, Q-F3).

### 4.2 Annotation: numbered annotations on the canvas
**UI:** card "Annotation", description "Select an object, it gets an outline with a numbered tab, and the annotation appears beside it. Numbers count up on their own." Fields **Title** and **Text**, the **Color** picker, button **Create annotation**.

**Behaviour:**
1. Select an object (frame, group or layer). **Create annotation** becomes enabled (Q-A1: is a title required as well?).
2. Write a title and text, pick a colour (default Yellow).
3. Create annotation → the plugin draws, see `reference/annotation-on-canvas.html`:
   - **Outline** around the object in the chosen colour (about 2px stroke, a few px outside the object bounds so it doesn't cover content).
   - **Number tab** attached to the outline, top-left, filled with the colour, mono number `01`, `02` …
   - **Annotation card** beside the object: border in the same colour, header with the number and the title, then the description.
4. Fields clear after creating; the colour stays.

**Numbering:** automatic, the next free number; the user never types it (Q-A2 scope, Q-A3 gaps).

**Canvas nodes:** outline, tab and card are plugin-made nodes **outside** the annotated object, grouped per annotation (e.g. `Annotation 01`) and tagged with pluginData (object ID, number, colour, title, text), so the plugin can find, renumber and move them. Re-position them when the object moves or resizes (same mechanism as the Flow arrows). These are not Figma's native Dev Mode annotations.

### 4.3 Annotation colours
These are canvas colours, not plugin UI colours, so they are not tokens of the plugin theme. Keep them in one constant list.

| Name | Hex | Text on the colour |
|---|---|---|
| Yellow (default) | #FFCD29 | navy #0D1321 (12.4:1) |
| Magenta | #E23CA4 | navy (4.8:1) |
| Cyan | #1BC4E0 | navy (8.8:1) |
| Green | #14AE5C | navy (6.4:1) |
| Purple | #9747FF | white (4.5:1) |
| Orange | #FF7A1A | navy (7.1:1) |

All pass AA for the number and title on the tab and card header; Magenta and Purple are close to the limit, so keep that text at least 11px semibold. Body text of the annotation card sits on white/neutral, not on the colour.

### 4.4 Quick notes
**Card "Quick note":** description (see section 2), text area (placeholder "What do you want to remember?"), button **Save note**: disabled while the text area is empty (trimmed). Saving clears the field and adds the note to the top of the list.

**List `### Quick notes (n)`** (Companion, below the Quick note card):
- **Nothing selected on the canvas (32):** each note card shows date/time and text.
- **An object selected (33):** each note card also shows **Add as annotation**.

**Add as annotation:** uses the selected object and runs 4.2 with the note text as the annotation text. How title and colour are set is open (Q-N3; recommended: fill the Annotation card and open it, so the user adds a title, picks a colour and presses Create annotation).

**Docs tab (34, 35):** a collapsible `### Quick notes (n)` section below the docs list / empty state, showing the same note cards **without actions**. Notes are **not** placed on the canvas and are **not** synced to GitHub in this round (Q-N7).

## 5. Data

| Data | Scope | Storage |
|---|---|---|
| Quick notes: `id`, `text`, `createdAt` | Per file (proposed, Q-N1) | `figma.root` pluginData, JSON list |
| Annotation counter / numbers | Per file or per page (Q-A2) | Derived from the annotation groups' pluginData |
| Annotation: object ID, number, colour, title, text | Per annotation | pluginData on the annotation group |
| Flow arrow: start ID, end ID | Per arrow | pluginData on the arrow group |
| Auto connect on/off, card open/closed | Per user | clientStorage |

No `linkedFrameId` on notes yet (frame linking is later, section 7).

## 6. Accessibility additions
- Switch: `role="switch"`, `aria-checked`, visible label as accessible name, keyboard Space/Enter.
- Collapsible headers: real buttons with `aria-expanded` and `aria-controls`.
- Colour picker: radio group with names; the colour is never the only cue (tick + ring + name).
- Disabled Connect / Create annotation / Save note: `aria-disabled`, out of the tab order; give a reason as `title` (e.g. "Select two frames").
- After a canvas action (connect, create annotation, save note), announce the result in an `aria-live="polite"` region (e.g. "Annotation 03 added").

## 7. Later, don't build now
- **Linking a quick note to a frame** (the "Link to" switch, "Link to frame", "LINKED TO" dropdown on the canvas boards). Idea: when you annotate a frame, the plugin offers the notes already linked to it.
- Arrow colour and style options.
- An annotation position option (top / right / bottom / left; a draft control exists on the canvas).
- The other Companion concepts on the canvas (CA-2…CA-5, CB-*, CC-*, REF-*: templates, guidance, "Claude asks", snippets).

## 8. Open questions: ask Jakob, don't guess
**Flow**
- Q-F1: More than two frames selected + Connect: chain them in selection order, or keep the button disabled? (Recommended: chain.)
- Q-F2: Connecting the same two frames twice: skip with an info note? (Recommended.)
- Q-F3: Removing an arrow: plain delete on the canvas only, or also an action in the plugin? And what happens when a connected frame is deleted?

**Annotation**
- Q-A1: Is the title required (button disabled without it), or only the selection?
- Q-A2: Does numbering run per page or per file?
- Q-A3: After deleting an annotation: leave the gap or renumber?
- Q-A4: Which side does the card go on: always right, or the side with free space?
- Q-A5: Several objects selected: one annotation each, or one around all?
- Q-A6: Editing an existing annotation later: select it and the card fills the fields?

**Quick notes**
- Q-N0: Final wording of the Quick note description (suggestion in section 2).
- Q-N1: Notes shared with everyone in the file (pluginData), or private (clientStorage)? "Visible in the docs" suggests shared.
- Q-N2: After "Add as annotation": keep the note (marked as used) or remove it?
- Q-N3: Add as annotation: create straight away, or fill the Annotation card first? (Recommended: fill the card.)
- Q-N4: Edit or delete notes? Not designed yet.
- Q-N5: List order: newest first? (Assumed.)
- Q-N6: Confirm the list sits below the Quick note card in Companion.
- Q-N7: Should notes ever be exported with Sync / Download all .zip?

## 9. Done when
- [ ] Three tabs; Companion matches screens 30–33, Docs matches 34–35 (PNG check at 468 × 760).
- [ ] Switch, collapsible card, colour picker and note card are reusable components built on the tokens.
- [ ] Flow: Connect with two frames draws an arrow between the closest sides; Auto connect chains on shift-click; arrows follow moved frames.
- [ ] Annotation: outline, number tab and card are drawn in the chosen colour with automatic numbering, outside the object, and follow it when it moves.
- [ ] Quick notes: save, list (newest first) in Companion and Docs, Add as annotation appears only when an object is selected.
- [ ] No frame-linking UI or data anywhere.
- [ ] Open questions answered by Jakob or listed as deviations in the PR.
