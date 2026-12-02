// The doc frame New doc builds (design/handover-04 §6) and its details (§7). Touches the `figma` global,
// like figmaHost.ts. Section types and layer roles live in plugin data; layer names are the fallback.
import { EMPTY_DETAILS, type DocDetails, type NewDoc } from "../messages";
import { WHAT, WHY } from "./extract";
import { parseMdLines, toMd, type ListType } from "./mdLines";
import { uuid } from "../uuid";

export const PD = {
  section: "fds.docSection",
  role: "fds.docRole",
  placeholder: "fds.placeholder",
  details: "fds.docDetails",
} as const;
export type SectionType = "table" | "screen" | "text";
const SECTION_NAME: Record<SectionType, string> = { table: "Table · section", screen: "Screen · section", text: "Text · section" };
const PH = { issue: "[ISSUE URL]", prototype: "[PROTOTYPE URL]", heading: "[Heading]", text: "[Text]" };
const C = { text: "#0D1321", muted: "#6B7280", line: "#D0D4DC", head: "#F0F1F4", hint: "#9AA1AE", white: "#FFFFFF" };

type Fonts = { mono: FontName; bold: FontName; regular: FontName };
let fontsP: Promise<Fonts> | null = null;
/** Google fonts, so Figma has them; Inter is the fallback. */
function fonts(): Promise<Fonts> {
  const load = async (f: FontName, fallback: FontName) => {
    try {
      await figma.loadFontAsync(f);
      return f;
    } catch {
      await figma.loadFontAsync(fallback);
      return fallback;
    }
  };
  fontsP ??= Promise.all([
    load({ family: "Red Hat Mono", style: "SemiBold" }, { family: "Inter", style: "Semi Bold" }),
    load({ family: "IBM Plex Sans", style: "SemiBold" }, { family: "Inter", style: "Semi Bold" }),
    load({ family: "IBM Plex Sans", style: "Regular" }, { family: "Inter", style: "Regular" }),
  ]).then(([mono, bold, regular]) => ({ mono, bold, regular }));
  return fontsP.catch((e) => {
    fontsP = null;
    throw e;
  });
}

// ---------- tags ----------

export const roleOf = (n: BaseNode): string => ("getPluginData" in n ? n.getPluginData(PD.role) : "");
export function sectionOf(n: BaseNode): SectionType | undefined {
  if (!("getPluginData" in n)) return undefined;
  const raw = n.getPluginData(PD.section);
  if (raw) {
    try {
      return (JSON.parse(raw) as { type: SectionType }).type;
    } catch {
      /* fall through to the name */
    }
  }
  const m = /^(Table|Screen|Text) · section$/.exec(n.name);
  return m ? (m[1].toLowerCase() as SectionType) : undefined;
}
const roleNodes = (root: SceneNode): SceneNode[] =>
  "findAllWithCriteria" in root ? (root as FrameNode).findAllWithCriteria({ pluginData: { keys: [PD.role] } }) : [];
const firstRole = (root: SceneNode, role: string) => roleNodes(root).find((n) => roleOf(n) === role);

/** A doc built by New doc has a title layer; a Mark-as-doc doc keeps its details in plugin data. */
export const isBuilt = (doc: SceneNode) => !!firstRole(doc, "title");

/** Inside a doc frame (any ancestor carries a doc id). */
export function insideDoc(n: BaseNode, docKey: string): boolean {
  for (let p = n.parent; p && p.type !== "PAGE"; p = p.parent) if ("getPluginData" in p && p.getPluginData(docKey)) return true;
  return false;
}

// ---------- read ----------

export function readDetails(doc: SceneNode): { title: string; details: DocDetails } {
  const title = firstRole(doc, "title");
  if (!title) {
    let details = EMPTY_DETAILS;
    try {
      const raw = doc.getPluginData(PD.details);
      if (raw) details = { ...EMPTY_DETAILS, ...JSON.parse(raw) };
    } catch {
      /* unreadable: treat as empty */
    }
    return { title: doc.name, details };
  }
  const textOf = (role: string) => {
    const n = firstRole(doc, role);
    return n?.type === "TEXT" ? n : null;
  };
  const desc = textOf("description");
  const what = textOf("what");
  const why = textOf("why");
  return {
    title: (title as TextNode).characters.trim() || doc.name,
    details: {
      description: desc ? desc.characters : "",
      issues: issueRows(doc)
        .map((r) => urlCell(r)?.characters.trim() ?? "")
        .filter((u) => u && u !== PH.issue),
      what: what ? readMd(what) : "",
      why: why ? readMd(why) : "",
    },
  };
}

function firstTable(doc: SceneNode): FrameNode | undefined {
  return roleNodes(doc).find((n) => roleOf(n) === "table") as FrameNode | undefined;
}
function issueRows(doc: SceneNode): FrameNode[] {
  const t = firstTable(doc);
  return t ? (t.children.filter((r) => roleOf(r) === "issue-row") as FrameNode[]) : [];
}
const urlCell = (row: FrameNode) => row.findAll((n) => n.type === "TEXT").pop() as TextNode | undefined;

/** Figma lists back to "1. …" / "- …" lines (Q-D1). */
function readMd(t: TextNode): string {
  const chars = t.characters;
  const segs = t.getStyledTextSegments(["listOptions"]);
  let pos = 0;
  return toMd(
    chars.split("\n").map((text) => {
      const seg = segs.find((s) => s.start <= pos && pos < Math.max(s.end, s.start + 1));
      pos += text.length + 1;
      return { text, list: (text && seg ? seg.listOptions.type : "NONE") as ListType };
    }),
  );
}

// ---------- write ----------

async function loadFontsOf(t: TextNode): Promise<void> {
  const names = t.characters.length ? t.getRangeAllFontNames(0, t.characters.length) : [t.fontName as FontName];
  await Promise.all(names.map((f) => figma.loadFontAsync(f)));
}

/** Markdown lines -> characters + real Figma list ranges (Q-D1). */
function writeMd(t: TextNode, md: string): void {
  const lines = parseMdLines(md);
  if (t.characters.length) t.setRangeListOptions(0, t.characters.length, { type: "NONE" });
  t.characters = lines.map((l) => l.text).join("\n");
  let pos = 0;
  for (const l of lines) {
    if (l.list !== "NONE" && l.text) t.setRangeListOptions(pos, pos + l.text.length, { type: l.list });
    pos += l.text.length + 1;
  }
}

/** Placeholder text is grey until it is replaced. */
function setCell(t: TextNode, value: string): void {
  const ph = t.getPluginData(PD.placeholder);
  t.characters = value || ph;
  t.fills = solid(value || !ph ? C.text : C.muted);
}

/** Edit details → Save (§7). Writes into the tagged layers, or into plugin data for a Mark-as-doc doc. */
export async function writeDetails(doc: FrameNode, title: string, d: DocDetails): Promise<void> {
  if (doc.name !== title) doc.name = title;
  const titleNode = firstRole(doc, "title") as TextNode | undefined;
  if (!titleNode) {
    doc.setPluginData(PD.details, JSON.stringify(d));
    return;
  }
  const f = await fonts();
  for (const t of roleNodes(doc)) if (t.type === "TEXT") await loadFontsOf(t);

  if (titleNode.characters !== title) titleNode.characters = title;

  const desc = firstRole(doc, "description") as TextNode | undefined;
  if (desc && !d.description.trim()) desc.remove();
  else if (desc) writeMd(desc, d.description);
  else if (d.description.trim()) {
    const t = body(f, d.description, "description");
    insertAfter(doc, titleNode, t);
  }

  const rows = issueRows(doc);
  if (!rows.length && d.issues.length) {
    const sec = tableSection(f, d.issues, false);
    insertAfter(doc, (firstRole(doc, "description") as SceneNode | undefined) ?? titleNode, sec);
  } else if (rows.length) {
    const want = d.issues.length ? d.issues : [""]; // emptied: the row stays, back to [ISSUE URL]
    while (rows.length < want.length) {
      const last = rows[rows.length - 1];
      const table = last.parent as FrameNode;
      const copy = last.clone();
      table.insertChild(table.children.indexOf(last) + 1, copy);
      rows.push(copy);
    }
    rows.forEach((r, i) => (i < want.length ? setCell(urlCell(r)!, want[i]) : r.remove()));
  }

  for (const [role, q, md] of [["what", WHAT, d.what], ["why", WHY, d.why]] as const) {
    const t = firstRole(doc, role) as TextNode | undefined;
    if (t && md.trim()) writeMd(t, md);
    else if (!t && md.trim()) append(doc, textSection(f, q, md, role)); // emptied: left alone (Q-D8)
  }
}

// ---------- build (§6) ----------

/** Builds, places and returns the doc frame; the caller marks it as a doc. */
export async function buildDocFrame(d: NewDoc): Promise<FrameNode> {
  const f = await fonts();
  const doc = figma.createFrame();
  doc.name = d.title;
  doc.layoutMode = "VERTICAL";
  doc.resize(1200, 100);
  doc.primaryAxisSizingMode = "AUTO";
  doc.counterAxisSizingMode = "FIXED";
  doc.paddingLeft = doc.paddingRight = doc.paddingTop = doc.paddingBottom = 64;
  doc.itemSpacing = 48;
  doc.fills = solid(C.white);

  const page = figma.currentPage;
  const others = page.children.filter((n) => n !== doc);
  if (others.length) {
    doc.x = Math.max(...others.map((n) => n.x + n.width)) + 200;
    doc.y = Math.min(...others.map((n) => n.y));
  } else {
    doc.x = Math.round(figma.viewport.center.x - 600);
    doc.y = Math.round(figma.viewport.center.y);
  }

  append(doc, tag(text(f.mono, 40, d.title.trim(), "Title"), "title"));
  if (d.description.trim()) append(doc, body(f, d.description, "description"));

  const standard = d.layout === "standard";
  if (standard || d.issues.length) append(doc, tableSection(f, d.issues, standard));
  if (standard) append(doc, screenSection(f));
  if (d.what.trim()) append(doc, textSection(f, WHAT, d.what, "what"));
  if (d.why.trim()) append(doc, textSection(f, WHY, d.why, "why"));
  if (standard && !d.what.trim() && !d.why.trim()) append(doc, textSection(f, "", "", "body"));
  return doc;
}

function tableSection(f: Fonts, issues: string[], prototype: boolean): FrameNode {
  const sec = section("table");
  const table = tag(stack("Table", "VERTICAL", 0), "table");
  append(sec, table);
  const row = (label: string, value: string, ph: string, role = "row", head = false) => {
    const r = tag(stack(head ? "Header" : label, "HORIZONTAL", 0), role);
    append(table, r);
    const cell = (s: string, w: number | null, p?: string) => {
      const c = stack("Cell", "VERTICAL", 0);
      c.paddingLeft = c.paddingRight = 16;
      c.paddingTop = c.paddingBottom = 12;
      c.fills = solid(head ? C.head : C.white);
      c.strokes = solid(C.line);
      c.strokeWeight = 1;
      append(r, c, w === null);
      if (w) {
        c.layoutSizingHorizontal = "FIXED";
        c.resize(w, c.height);
      }
      const t = text(head ? f.bold : f.regular, 16, s, s);
      if (p) {
        t.setPluginData(PD.placeholder, p);
        setCell(t, s);
      }
      append(c, t);
    };
    cell(label, 240);
    cell(value, null, ph || undefined);
  };
  row("Link", "URL", "", "header", true);
  for (const i of issues.length ? issues : [""]) row("Issue", i, PH.issue, "issue-row");
  if (prototype) row("Prototype", "", PH.prototype);
  return sec;
}

function screenSection(f: Fonts): FrameNode {
  const sec = section("screen");
  const row = stack("Screen", "HORIZONTAL", 32);
  append(sec, row);
  const slot = tag(stack("Screen slot", "VERTICAL", 0), "slot");
  row.appendChild(slot); // hugs its content: the placed screen
  const hint = hintBox("_Screen hint", 360, 640);
  hint.primaryAxisAlignItems = "CENTER";
  hint.counterAxisAlignItems = "CENTER";
  slot.appendChild(hint);
  hint.layoutSizingVertical = "FIXED";
  append(hint, centered(text(f.bold, 16, "Screen", "Screen")));
  append(hint, centered(text(f.regular, 14, "Place a screen here, or leave it empty.", "Hint", C.muted)));

  const col = tag(stack("Annotations", "VERTICAL", 16), "annotations");
  append(row, col);
  col.layoutGrow = 1;
  const chint = hintBox("_Annotations hint", 0, 0);
  append(col, chint);
  append(chint, text(f.regular, 16, "Annotations appear here", "Hint", C.muted));
  return sec;
}

function textSection(f: Fonts, heading: string, md: string, role: "what" | "why" | "body"): FrameNode {
  const sec = section("text");
  const h = tag(text(f.mono, 24, heading || PH.heading, "Heading"), "heading");
  append(sec, h);
  const b = body(f, md, role);
  append(sec, b);
  if (!heading) {
    h.setPluginData(PD.placeholder, PH.heading);
    b.setPluginData(PD.placeholder, PH.text);
    setCell(h, "");
    setCell(b, "");
  }
  return sec;
}

function body(f: Fonts, md: string, role: string): TextNode {
  const t = tag(text(f.regular, 16, "", role === "description" ? "Description" : "Text"), role);
  writeMd(t, md);
  return t;
}

// ---------- hints (§6.4): hidden while the slot / column has content ----------

/** Show or hide the slot and annotation-column hints under `root`. Only writes when something changes. */
export function syncHints(root: PageNode | FrameNode): void {
  for (const n of root.findAllWithCriteria({ types: ["FRAME"], pluginData: { keys: [PD.role] } })) {
    const role = roleOf(n);
    if (role !== "slot" && role !== "annotations") continue;
    const hint = n.children.find((c) => c.name.startsWith("_") && c.name.endsWith("hint"));
    if (!hint) continue;
    const empty = n.children.every((c) => c === hint);
    if (hint.visible !== empty) hint.visible = empty;
  }
}

/** Keep the hints in step while people place or remove screens and annotations. */
export function watchHints(onError: (e: unknown) => void): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  figma.on("documentchange", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      try {
        syncHints(figma.currentPage);
      } catch (e) {
        onError(e);
      }
    }, 300);
  });
}

/** The annotation column of the Screen section whose slot holds `target`, if any (§6.4). */
export function annotationColumnFor(target: BaseNode): FrameNode | null {
  for (let p = target.parent; p && p.type !== "PAGE"; p = p.parent) {
    if (roleOf(p) !== "slot") continue;
    for (let s: BaseNode | null = p.parent; s && s.type !== "PAGE"; s = s.parent)
      if (sectionOf(s) === "screen") return (roleNodes(s as FrameNode).find((n) => roleOf(n) === "annotations") as FrameNode) ?? null;
    return null;
  }
  return null;
}

/** A duplicated section keeps its type and gets a new id (§6.3). */
export function fixSectionIds(doc: SceneNode): void {
  if (!("findAllWithCriteria" in doc)) return;
  const seen = new Set<string>();
  for (const s of (doc as FrameNode).findAllWithCriteria({ pluginData: { keys: [PD.section] } })) {
    const type = sectionOf(s);
    let id = "";
    try {
      id = JSON.parse(s.getPluginData(PD.section)).id;
    } catch {
      /* rewritten below */
    }
    if (!type) continue;
    if (!id || seen.has(id)) s.setPluginData(PD.section, JSON.stringify({ type, id: (id = uuid()) }));
    seen.add(id);
  }
}

// ---------- node helpers ----------

function solid(hex: string): SolidPaint[] {
  const c = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  return [{ type: "SOLID", color: { r: c(1), g: c(3), b: c(5) } }];
}
function tag<T extends SceneNode>(n: T, role: string): T {
  n.setPluginData(PD.role, role);
  return n;
}
function section(type: SectionType): FrameNode {
  const s = stack(SECTION_NAME[type], "VERTICAL", 16);
  s.setPluginData(PD.section, JSON.stringify({ type, id: uuid() }));
  return s;
}
function stack(name: string, dir: "HORIZONTAL" | "VERTICAL", gap: number): FrameNode {
  const s = figma.createFrame();
  s.name = name;
  s.layoutMode = dir;
  s.primaryAxisSizingMode = "AUTO";
  s.counterAxisSizingMode = "AUTO";
  s.itemSpacing = gap;
  s.fills = [];
  s.clipsContent = false;
  return s;
}
function hintBox(name: string, w: number, h: number): FrameNode {
  const b = stack(name, "VERTICAL", 8);
  b.paddingLeft = b.paddingRight = b.paddingTop = b.paddingBottom = 16;
  b.strokes = solid(C.hint);
  b.strokeWeight = 1;
  b.dashPattern = [6, 4];
  b.cornerRadius = 4;
  if (w) {
    b.primaryAxisSizingMode = b.counterAxisSizingMode = "FIXED";
    b.resize(w, h);
  }
  return b;
}
function text(font: FontName, size: number, chars: string, name: string, color = C.text): TextNode {
  const t = figma.createText();
  t.name = name;
  t.fontName = font;
  t.fontSize = size;
  t.fills = solid(color);
  t.characters = chars;
  return t;
}
function centered(t: TextNode): TextNode {
  t.textAlignHorizontal = "CENTER";
  return t;
}
/** Append into an auto-layout parent; texts and sections fill its width, wrapping text grows in height. */
function append(parent: FrameNode, n: SceneNode, fill = true): void {
  parent.appendChild(n);
  if (n.type === "TEXT") n.textAutoResize = "HEIGHT";
  if (fill && "layoutSizingHorizontal" in n) n.layoutSizingHorizontal = "FILL";
}
function insertAfter(parent: FrameNode, ref: SceneNode, n: SceneNode): void {
  parent.insertChild(parent.children.indexOf(ref) + 1, n);
  if (n.type === "TEXT") n.textAutoResize = "HEIGHT";
  if ("layoutSizingHorizontal" in n) n.layoutSizingHorizontal = "FILL";
}
