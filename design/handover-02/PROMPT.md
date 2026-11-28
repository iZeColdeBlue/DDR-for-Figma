Implement round 2 of the Figma Docs Sync UI from the design handoff in `design/handover-02/` (this folder): the redesigned Docs tab (Home) and Settings tab.

Context: handoff 01 in `design/handover/` is already implemented. This round only changes Home and Settings. Everything from handoff 01 still applies unless `handover-02/HANDOFF.md` says otherwise.

How to work:
1. Read `design/handover-02/HANDOFF.md` completely first. It is the source of truth. Section 1 lists what changes compared to what you built last time. Then look at `screens/png/` (the `-full` PNGs show the scrolled content) and open `screens/*.html` in a browser.
2. Ask me about the open questions in section 8 before you build those parts, Q1 (saving personal overrides) first. Don't guess.
3. Reuse the existing tokens and components from round 1. Add or change only what section 3 lists (section heading with scope tag, doc card, frame link, Show more toggle, status label in the four status colours, disclosure row, token card). No raw hex values.
4. Build in this order: Settings autosave and the new Settings page (23 → 24 → 25), then the doc states and cards (21), then the frame link navigation, then the empty state (20) and the no-repository Home (22).
5. Use `screens/NN-*.html` as the pixel and copy reference. Copy every text word for word, except the two normalisations in section 2 (footer labels on 20, mono "Advanced" heading on 25). The inline styles are a spec, not code to paste.
6. Remove what section 9 lists and replace old screens 13, 14 and 17.
7. Check the accessibility additions in section 7 together with the round-1 checklist.

When you're done, go through the "Done when" list in section 10 and report what is finished, what deviates from the design and why, and which open questions are still open.
