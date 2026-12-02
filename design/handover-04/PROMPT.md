We're continuing the Figma Docs Sync plugin. Handoffs 01–03 are built. This round is the Docs tab doc builder.

Read `design/handover-04/HANDOFF.md` first, then open the screens in `design/handover-04/screens/` and the reference in `design/handover-04/reference/`. Handoffs 01–03 still apply wherever 04 doesn't override them.

Scope:
1. Docs header and footer (sections 4.1, 4.2): Refresh icon, Download all link, New doc + Mark as doc pair driven by the selection, Sync all as the primary action, the no-repository variant.
2. Doc cards (4.3): description, Show more on every card, read-only details, Edit details / Add details.
3. New doc and Edit details forms (5).
4. The doc frame New doc builds on the canvas, with tagged Table, Screen and Text sections and placeholders (6), and the details model (7).
5. The Markdown export for these sections (6.5).

Not in scope: templates, the Add screen panel, the config file, the Guide (section 10). Don't build them and don't add data for them.

Before you start: answer the coding-agent questions Q-C4 to Q-C9 in section 11 from the existing code, and tell me if any answer changes the plan. For the Q-D questions, use the assumption written in the spec and list each one as a deviation in the PR unless I answer it. Build in the order above, and check each screen against its PNG at 468 × 760.
