Implement round 3 of the Figma Docs Sync UI from the design handoff in `design/handover-03/` (this folder): the new **Companion** tab with three features (Flow, Annotation, Quick notes) and a Quick notes section in the Docs tab.

Context: handoffs 01 (`design/handover/`) and 02 (`design/handover-02/`) are implemented. Everything there still applies unless `handover-03/HANDOFF.md` says otherwise.

How to work:
1. Read `design/handover-03/HANDOFF.md` completely first. It is the source of truth. Then look at `screens/png/` and `reference/png/`, and open the HTML files in a browser.
2. **Do not build any link between quick notes and frames** (no "Link to" switch, no "Link to frame", no "LINKED TO", no frame ID on notes). That's a later feature (section 7).
3. Read the technical constraint in 4.1: FigJam connectors can't be created in Figma Design files, so Flow draws the plugin's own arrows. Same approach for the annotation outline, tab and card.
4. Ask me the open questions in section 8 before you build the parts they affect. Start with Q-F1, Q-A1, Q-A2 and Q-N1. Don't guess.
5. Build in this order:
   - the components (Switch, collapsible card, colour picker, note card) and the three-tab bar
   - Quick notes (simplest, no canvas drawing)
   - Annotation
   - Flow
6. Use the tokens from round 1 and no raw hex, except the six annotation colours in 4.3, which belong in one constant list. Copy every text word for word from the screens, except where section 2 says otherwise.
7. Check the accessibility additions in section 6 together with the earlier checklists.

When you're done, go through "Done when" in section 9. Report what is finished, what deviates from the design and why, and which questions are still open.
