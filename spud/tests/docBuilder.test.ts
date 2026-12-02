// HANDOFF-04: doc-builder sections in the export (§6.5), Mark-as-doc details (§7), Markdown lists (Q-D1).
import { beforeEach, describe, expect, it } from "vitest";
import { extractDoc } from "../src/extract/extract";
import { mdToBlocks, parseMdLines, toMd } from "../src/extract/mdLines";
import { renderDoc } from "../src/render/markdown";
import { computeDiff } from "../src/sync/diff";
import type { NodeLike } from "../src/extract/nodeLike";
import { frame, resetIds, seg, shape, text } from "./helpers/fakeNodes";

beforeEach(resetIds);
const tagged = (n: NodeLike, o: Partial<NodeLike>): NodeLike => ({ ...n, ...o });
const t = (s: string, o: Partial<NodeLike> = {}) => tagged(text("T", [seg(s)]), o);
const sec = (type: "table" | "screen" | "text", kids: NodeLike[]) => tagged(frame(type, kids, { layout: "VERTICAL" }), { section: type });
const row = (a: string, b: string, ph?: string) => frame("row", [frame("c", [t(a)], { paint: true }), frame("c", [t(b, ph ? { placeholder: ph } : {})], { paint: true })], { layout: "HORIZONTAL", paint: true });
const table = (...rows: NodeLike[]) => sec("table", [tagged(frame("Table", rows, { layout: "VERTICAL" }), { role: "table" })]);
const screen = (content: NodeLike[]) => sec("screen", [frame("Screen", [tagged(frame("slot", content, { id: "SLOT" }), { role: "slot" }), tagged(frame("col", []), { role: "annotations" })], { layout: "HORIZONTAL" })]);
const textSec = (h: string, b: string, ph = false) =>
  sec("text", [t(h, { role: "heading", ...(ph ? { placeholder: h } : {}) }), t(b, { role: "body", ...(ph ? { placeholder: b } : {}) })]);
const md = (root: NodeLike) => renderDoc(extractDoc(root, { docId: "D", path: "docs/x.md" }), { docsFolder: "docs", relPath: "x.md" }).markdown.split("-->\n")[1];

describe("doc frame export (§6.5)", () => {
  it("title, description, table with placeholder rows kept (Q-D5), text section", () => {
    const doc = frame("Checkout payment form", [
      t("Checkout payment form", { role: "title" }),
      t("Redesign of the payment step.", { role: "description" }),
      table(row("Link", "URL"), row("Issue", "github.com/x/issues/1", "[ISSUE URL]"), row("Prototype", "[PROTOTYPE URL]", "[PROTOTYPE URL]")),
      screen([]),
      textSec("What are we changing?", "Pay | later"),
    ], { layout: "VERTICAL" });
    expect(md(doc)).toBe(
      [
        "",
        "# Checkout payment form",
        "",
        "Redesign of the payment step.",
        "",
        "| Link | URL |",
        "| --- | --- |",
        "| Issue | github.com/x/issues/1 |",
        "| Prototype | \\[PROTOTYPE URL\\] |",
        "",
        "## What are we changing?",
        "",
        "Pay | later",
        "",
      ].join("\n"),
    );
  });

  it("leaves out placeholder-only sections and empty screens (Q-D4)", () => {
    const doc = frame("D", [
      t("D", { role: "title" }),
      table(row("Link", "URL"), row("Issue", "[ISSUE URL]", "[ISSUE URL]"), row("Prototype", "[PROTOTYPE URL]", "[PROTOTYPE URL]")),
      screen([]),
      textSec("[Heading]", "[Text]", true),
    ]);
    expect(md(doc)).toBe("\n# D\n");
  });

  it("a filled screen slot is one image named after the doc, with its annotations as a numbered list", () => {
    const root = { ...frame("Pay", [t("Pay", { role: "title" }), screen([shape("Checkout screen")])]), annotations: [
      { n: "01", title: "CTA", text: "Disabled until valid", path: ["btn", "SLOT"] },
      { n: "02", title: "", text: "Errors inline", path: ["SLOT"] },
    ] };
    const m = extractDoc(root, { docId: "D", path: "docs/x.md" });
    expect(m.blocks[1]).toMatchObject({ type: "image", nodeId: "SLOT", alt: "Pay screen 1", annotationList: true });
    expect(md(root)).toContain("![Pay screen 1](assets/x/SLOT.png)\n\n1. **CTA**: Disabled until valid\n2. Errors inline");
  });

  it("title and section headings stay headings even in a mono font, and body text never becomes one", () => {
    const doc = frame("D", [t("D", { role: "title" }), sec("text", [tagged(text("H", [seg("Why", { fontFamily: "Red Hat Mono", fontSize: 24 })]), { role: "heading" }), tagged(text("B", [seg("Big", { fontSize: 60 })]), { role: "body" })])]);
    expect(md(doc)).toBe("\n# D\n\n## Why\n\nBig\n");
  });

  it("Figma lists in a Text section come out as Markdown lists", () => {
    const body = tagged(text("B", [seg("Pay disabled\nErrors inline", { list: "ORDERED" })]), { role: "what" });
    expect(md(frame("D", [sec("text", [t("What are we changing?", { role: "heading" }), body])]))).toBe("\n## What are we changing?\n\n1. Pay disabled\n2. Errors inline\n");
  });
});

describe("Mark-as-doc details (§7, Q-D9)", () => {
  it("description and issues under the title, What/Why at the end; the frame is untouched", () => {
    const root = { ...frame("D", [text("T", [seg("Title", { fontSize: 32 })]), text("B", [seg("Body text here")], { y: 50 })]), details: { description: "About it.", issues: ["a/1", "a/2"], what: "- one\n- two", why: "" } };
    expect(md(root)).toBe("\n# Title\n\nAbout it.\n\n| Link | URL |\n| --- | --- |\n| Issue | a/1 |\n| Issue | a/2 |\n\nBody text here\n\n## What are we changing?\n\n- one\n- two\n");
  });
});

describe("Markdown lines (Q-D1)", () => {
  it("round-trips numbered and bulleted lines", () => {
    const s = "1. Pay\n2. Errors\nplain\n- a\n- b";
    expect(parseMdLines(s).map((l) => l.list)).toEqual(["ORDERED", "ORDERED", "NONE", "UNORDERED", "UNORDERED"]);
    expect(toMd(parseMdLines(s))).toBe(s);
  });
  it("renumbers ordered runs and keeps plain text escaped as a paragraph", () => {
    expect(toMd(parseMdLines("3. a\n7) b"))).toBe("1. a\n2. b");
    expect(mdToBlocks("1. a\n\n2025. was a year")).toMatchObject([{ type: "list", ordered: true }, { type: "list", ordered: true }]);
    expect(mdToBlocks("Just text")).toEqual([{ type: "paragraph", spans: [{ text: "Just text" }] }]);
  });
});

describe("rename moves the file (Q-D7)", () => {
  it("old files of a renamed doc are deleted without asking", () => {
    const r = computeDiff({
      docs: [{ docId: "A", path: "docs/new.md", nodeId: "1:1", files: { "docs/new.md": "m2" } }],
      manifest: { version: 1, docs: { A: { path: "docs/old.md", nodeId: "1:1", files: { "docs/old.md": "m1" } } } },
      remote: { "docs/old.md": "m1" },
    });
    expect(r.deletes).toEqual([{ path: "docs/old.md", docId: "A" }]);
    expect(r.pendingDeletes).toEqual([]);
  });
  it("a removed image of an unrenamed doc still waits for confirmation", () => {
    const r = computeDiff({
      docs: [{ docId: "A", path: "docs/a.md", nodeId: "1:1", files: { "docs/a.md": "m2" } }],
      manifest: { version: 1, docs: { A: { path: "docs/a.md", nodeId: "1:1", files: { "docs/a.md": "m1", "docs/assets/a/1.png": "i" } } } },
      remote: { "docs/a.md": "m1", "docs/assets/a/1.png": "i" },
    });
    expect(r.pendingDeletes.map((d) => d.path)).toEqual(["docs/assets/a/1.png"]);
  });
});
