// extract rules (blueprint §5), applied to a NodeLike tree. Pure: no `figma` global.
import type { Annotation, Block, DocModel, Span } from "../types";
import type { NodeLike, TextSegmentLike } from "./nodeLike";
import { mdToBlocks } from "./mdLines";

export type ExtractMeta = {
  docId: string;
  /** full repo path, e.g. "docs/buttons.md" */
  path: string;
  fileKey?: string;
};

const CONTAINER_TYPES = new Set(["FRAME", "GROUP", "SECTION"]);
const MONO_RE = /mono|courier|consolas|menlo|monaco|source code|fira code|jetbrains/i;

export function isSkipped(n: NodeLike): boolean {
  return n.visible === false || n.name.startsWith("_");
}

export function extractDoc(root: NodeLike, meta: ExtractMeta): DocModel {
  const items = collectItems(root, { title: root.name, screens: 0 }); // reading-ordered leaf items
  const sizes = fontSizeRanks(items);
  const blocks: Block[] = [];
  for (const it of items) {
    if (it.kind === "image") blocks.push({ type: "image", alt: it.alt ?? it.node.name, nodeId: it.node.id, ...(it.alt ? { annotationList: true } : {}) });
    else if (it.kind === "text") pushTextBlocks(blocks, it.node, sizes);
    else if (it.kind === "heading") blocks.push({ type: "heading", level: it.level, spans: [{ text: textOf(it.node).trim() }] });
    else if (it.kind === "body") pushTextBlocks(blocks, it.node, NO_HEADINGS);
    else blocks.push(tableBlock(it.node));
  }
  if (root.details) addDetails(blocks, root.details);
  // Each annotation goes under the image that contains its object; the rest go at the end.
  const rest: Annotation[] = [];
  for (const a of root.annotations ?? []) {
    const img = blocks.find((b): b is Extract<Block, { type: "image" }> => b.type === "image" && !!a.path?.includes(b.nodeId));
    if (img) (img.annotations ??= []).push(a);
    else rest.push(a);
  }
  return {
    docId: meta.docId,
    title: root.name,
    path: meta.path,
    figma: { fileKey: meta.fileKey, nodeId: root.id },
    blocks,
    ...(rest.length ? { annotations: rest } : {}),
  };
}

// ---------- doc builder sections (HANDOFF-04 §6) ----------

const NO_HEADINGS = { body: 0, larger: [] as number[] };
const textOf = (n: NodeLike): string => (n.segments ?? []).map((s) => s.text).join("");
const flatten = (n: NodeLike): NodeLike[] => [n, ...(n.children ?? []).flatMap(flatten)];

/** Left out of the file (Q-D4): a Screen with an empty slot, or a section whose placeholders are all untouched. */
function placeholderOnly(section: NodeLike): boolean {
  const nodes = flatten(section);
  if (section.section === "screen") return !nodes.some((n) => n.role === "slot" && n.children?.length);
  const ph = nodes.filter((n) => n.placeholder !== undefined);
  return ph.length > 0 && ph.every((n) => textOf(n).trim() === n.placeholder);
}

/** Rows = the table's children in order, cells = each row's text, placeholders kept as typed (Q-D5). */
function tableBlock(table: NodeLike): Block {
  const cellText = (c: NodeLike) => flatten(c).filter((n) => n.type === "TEXT" && !isSkipped(n)).map(textOf).join(" ").trim();
  const rows = orderChildren(table)
    .filter((r) => !isSkipped(r))
    .map((r) => (r.type === "TEXT" ? [textOf(r)] : orderChildren(r).filter((c) => !isSkipped(c)).map(cellText)));
  return { type: "table", rows: rows.filter((r) => r.length) };
}

export const WHAT = "What are we changing?";
export const WHY = "Why are we changing it?";

/** Mark-as-doc details (§7, Q-D9): description and issues under the title, What/Why at the end. */
function addDetails(blocks: Block[], d: NonNullable<NodeLike["details"]>): void {
  const top: Block[] = mdToBlocks(d.description);
  if (d.issues.length) top.push({ type: "table", rows: [["Link", "URL"], ...d.issues.map((i) => ["Issue", i])] });
  blocks.splice(blocks[0]?.type === "heading" && blocks[0].level === 1 ? 1 : 0, 0, ...top);
  for (const [q, md] of [[WHAT, d.what], [WHY, d.why]] as const)
    if (md.trim()) blocks.push({ type: "heading", level: 2, spans: [{ text: q }] }, ...mdToBlocks(md));
}

// ---------- reading order & container flattening ----------

type Item =
  | { kind: "text" | "body" | "table"; node: NodeLike }
  | { kind: "image"; node: NodeLike; /** Screen slot: "<doc title> screen <n>" */ alt?: string }
  | { kind: "heading"; level: 1 | 2; node: NodeLike };
type Ctx = { title: string; screens: number };

function collectItems(container: NodeLike, ctx: Ctx): Item[] {
  const out: Item[] = [];
  for (const child of orderChildren(container)) {
    if (isSkipped(child)) continue;
    if (child.section) {
      if (!placeholderOnly(child)) out.push(...collectItems(child, ctx));
      continue;
    }
    switch (child.role) {
      case "title":
        out.push({ kind: "heading", level: 1, node: child });
        continue;
      case "heading":
        out.push({ kind: "heading", level: 2, node: child });
        continue;
      case "description":
      case "what":
      case "why":
      case "body":
        out.push({ kind: "body", node: child });
        continue;
      case "table":
        out.push({ kind: "table", node: child });
        continue;
      case "slot":
        if (child.children?.length) out.push({ kind: "image", node: child, alt: `${ctx.title} screen ${++ctx.screens}` });
        continue;
      case "annotations":
        continue; // its cards come out as the list under the screen
    }
    if (child.type === "TEXT") {
      out.push({ kind: "text", node: child });
    } else if (CONTAINER_TYPES.has(child.type) && !child.hasVisiblePaint) {
      out.push(...collectItems(child, ctx)); // transparent container: recurse
    } else {
      out.push({ kind: "image", node: child }); // rule 4: anything else becomes an image
    }
  }
  return out;
}

/** Auto-layout order if set, otherwise top-to-bottom rows (>50% y-overlap), left-to-right within a row. */
export function orderChildren(container: NodeLike): NodeLike[] {
  const kids = (container.children ?? []).filter((c) => c.visible !== false);
  const lm = container.layoutMode;
  if (lm === "HORIZONTAL" || lm === "VERTICAL") return kids;

  const sorted = [...kids].sort((a, b) => a.y - b.y || a.x - b.x);
  const rows: { top: number; bottom: number; nodes: NodeLike[] }[] = [];
  for (const n of sorted) {
    const row = rows.find((r) => overlapRatio(r.top, r.bottom, n.y, n.y + n.height) > 0.5);
    if (row) {
      row.nodes.push(n);
      row.top = Math.min(row.top, n.y);
      row.bottom = Math.max(row.bottom, n.y + n.height);
    } else {
      rows.push({ top: n.y, bottom: n.y + n.height, nodes: [n] });
    }
  }
  rows.sort((a, b) => a.top - b.top);
  return rows.flatMap((r) => r.nodes.sort((a, b) => a.x - b.x));
}

function overlapRatio(aTop: number, aBottom: number, bTop: number, bBottom: number): number {
  const overlap = Math.min(aBottom, bBottom) - Math.max(aTop, bTop);
  const minH = Math.min(aBottom - aTop, bBottom - bTop);
  if (overlap <= 0) return 0;
  if (minH <= 0) return 1; // zero-height node lying inside the row's span
  return overlap / minH;
}

// ---------- headings ----------

type SizeInfo = { body: number; larger: number[] }; // larger sizes, descending

function fontSizeRanks(items: Item[]): SizeInfo {
  const chars = new Map<number, number>();
  for (const it of items) {
    if (it.kind !== "text") continue;
    for (const s of it.node.segments ?? []) {
      const n = s.text.replace(/\s/g, "").length;
      if (n) chars.set(s.fontSize, (chars.get(s.fontSize) ?? 0) + n);
    }
  }
  let body = 0;
  let best = -1;
  for (const [size, n] of chars) {
    if (n > best || (n === best && size < body)) {
      best = n;
      body = size;
    }
  }
  const larger = [...chars.keys()].filter((s) => s > body).sort((a, b) => b - a);
  return { body, larger };
}

/** Level from a text style name, "paragraph" if the style is clearly body text, or undefined if unrecognised. */
export function levelFromStyleName(name: string): 1 | 2 | 3 | 4 | "paragraph" | undefined {
  const n = name.trim();
  const h = /(?:^|[^A-Za-z0-9])(?:h|heading\s*)([1-6])(?![0-9])/i.exec(n);
  if (h) return Math.min(parseInt(h[1], 10), 4) as 1 | 2 | 3 | 4;
  if (/sub-?title|sub-?heading/i.test(n)) return 2;
  if (/(?:^|[^A-Za-z])title(?:[^A-Za-z]|$)/i.test(n)) return 1;
  if (/(?:^|[^A-Za-z])(body|paragraph|caption|label|text)(?:[^A-Za-z]|$)/i.test(n)) return "paragraph";
  return undefined;
}

function headingLevel(seg: TextSegmentLike, sizes: SizeInfo): 1 | 2 | 3 | 4 | undefined {
  if (seg.styleName) {
    const fromStyle = levelFromStyleName(seg.styleName);
    if (fromStyle === "paragraph") return undefined;
    if (fromStyle) return fromStyle;
  }
  const rank = sizes.larger.indexOf(seg.fontSize);
  if (rank < 0) return undefined;
  return Math.min(rank + 1, 4) as 1 | 2 | 3 | 4;
}

// ---------- text nodes ----------

type Para = { spans: Span[]; first: TextSegmentLike; text: string };

function pushTextBlocks(blocks: Block[], node: NodeLike, sizes: SizeInfo): void {
  // Consecutive list paragraphs of the same kind within ONE text node form one list.
  let open: Extract<Block, { type: "list" }> | null = null;
  for (const para of splitParagraphs(node.segments ?? [])) {
    if (!para.text.trim()) continue;
    const first = para.first;
    if (first.list !== "NONE") {
      const ordered = first.list === "ORDERED";
      if (open && open.ordered === ordered) {
        open.items.push(para.spans);
      } else {
        open = { type: "list", ordered, items: [para.spans] };
        blocks.push(open);
      }
      continue;
    }
    open = null;
    const level = headingLevel(first, sizes);
    if (level) blocks.push({ type: "heading", level, spans: para.spans });
    else blocks.push({ type: "paragraph", spans: para.spans });
  }
}

/** Split styled segments on newlines; paragraph properties come from the paragraph's first non-blank segment. */
function splitParagraphs(segments: TextSegmentLike[]): Para[] {
  const paras: Para[] = [];
  let cur: { spans: Span[]; first?: TextSegmentLike; text: string } = { spans: [], text: "" };
  const flush = () => {
    if (cur.first || cur.text) {
      paras.push({ spans: cur.spans, first: cur.first as TextSegmentLike, text: cur.text });
    }
    cur = { spans: [], text: "" };
  };
  for (const seg of segments) {
    const pieces = seg.text.split(/\r\n|\n|\r/);
    pieces.forEach((piece, i) => {
      if (i > 0) flush();
      if (piece === "") {
        if (!cur.first) cur.first = seg; // keeps list/size info for an empty-start paragraph
        return;
      }
      if (!cur.first || !cur.text.trim()) cur.first = seg;
      cur.spans.push(toSpan(piece, seg));
      cur.text += piece;
    });
  }
  flush();
  return paras.filter((p) => p.first);
}

function toSpan(text: string, s: TextSegmentLike): Span {
  const span: Span = { text };
  if (s.fontWeight >= 600 || /bold|black|heavy/i.test(s.fontStyle)) span.bold = true;
  if (/italic|oblique/i.test(s.fontStyle)) span.italic = true;
  if (MONO_RE.test(s.fontFamily)) span.code = true;
  if (s.href) span.href = s.href;
  return span;
}
