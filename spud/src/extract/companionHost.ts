// Companion tab on the canvas (design/handover-03 §4): Flow arrows and numbered annotations, plus the
// Companion's clientStorage. Touches the `figma` global, like figmaHost.ts; the geometry is in companion/geometry.ts.
// figma.createConnector() is FigJam-only, so arrows are the plugin's own vectors (HANDOFF-03 §4.1).
import { ANNOTATION_COLORS, CARD_BODY, FLOW_COLOR, colorByName, type AnnotationColor } from "../companion/colors";
import { CARD_GAP_X, OUTLINE_GAP, pad2, placeCard, route, type Rect } from "../companion/geometry";
import type { Annotation } from "../types";
import { DEFAULT_COMPANION_PREFS, type CompanionPrefs, type QuickNote, type SelectionCounts } from "../messages";

/** Plugin data. Every node the plugin draws carries `kind`, so its own changes can be told apart. */
const K = {
  kind: "fds.kind",
  from: "fds.from",
  to: "fds.to",
  route: "fds.route",
  target: "fds.target",
  ann: "fds.ann",
  objPos: "fds.objPos",
  outlineSet: "fds.outlineSet",
  style: "fds.style",
  created: "fds.created",
  n: "fds.n",
  title: "fds.title",
  text: "fds.text",
  color: "fds.color",
} as const;
const STORE = { prefs: "fds.companion", notes: (fileId: string) => `fds.notes:${fileId}` } as const;
const FRAME_LIKE = ["FRAME", "COMPONENT", "COMPONENT_SET", "INSTANCE"];
const SCREEN_TYPES = [...FRAME_LIKE, "SECTION"];
const GEOMETRY: string[] = ["x", "y", "width", "height", "relativeTransform", "parent"];
const CARD_W = 400;

let autoConnect = false;
/** selected node ids in the order they were selected (figma.currentPage.selection has no reliable order) */
let order: string[] = [];

function isOurs(n: BaseNode): boolean {
  for (let p: BaseNode | null = n; p && p.type !== "PAGE"; p = p.parent) if ("getPluginData" in p && p.getPluginData(K.kind)) return true;
  return false;
}
const isScreen = (n: SceneNode) => SCREEN_TYPES.includes(n.type);
const pick = (): SceneNode[] => figma.currentPage.selection.filter((n) => !isOurs(n));

// ---------- storage (per user) ----------
export async function loadCompanion(fileId: string): Promise<{ prefs: CompanionPrefs; notes: QuickNote[] }> {
  const prefs: CompanionPrefs = { ...DEFAULT_COMPANION_PREFS, ...(((await figma.clientStorage.getAsync(STORE.prefs)) as Partial<CompanionPrefs>) ?? {}) };
  autoConnect = prefs.autoConnect;
  const notes = await figma.clientStorage.getAsync(STORE.notes(fileId));
  return { prefs, notes: Array.isArray(notes) ? notes : [] };
}
export async function savePrefs(p: CompanionPrefs): Promise<void> {
  autoConnect = p.autoConnect;
  await figma.clientStorage.setAsync(STORE.prefs, { autoConnect: p.autoConnect, closed: p.closed });
}
export async function saveNotes(fileId: string, notes: QuickNote[]): Promise<void> {
  await figma.clientStorage.setAsync(STORE.notes(fileId), notes.map(({ id, text, createdAt, annotated }) => ({ id, text, createdAt, annotated: !!annotated })));
}

// ---------- selection ----------
export function counts(): SelectionCounts {
  const sel = pick();
  return { objects: sel.length, frames: sel.filter(isScreen).length };
}

/**
 * Keep the selection order and, with Auto connect on, connect the last frame to a shift-clicked one.
 * Returns an announcement when an arrow was drawn or skipped.
 */
export async function trackSelection(): Promise<{ text: string; note?: boolean } | null> {
  const sel = pick();
  const ids = sel.map((n) => n.id);
  const kept = order.filter((id) => ids.includes(id));
  const added = ids.filter((id) => !kept.includes(id));
  const pureAdd = kept.length === order.length && kept.length > 0 && added.length === 1;
  const last = kept[kept.length - 1];
  order = [...kept, ...added];
  if (!autoConnect || !pureAdd) return null;
  const a = sel.find((n) => n.id === last)!;
  const b = sel.find((n) => n.id === added[0])!;
  if (!isScreen(a) || !isScreen(b)) return null;
  return (await connectPair(a, b)) ? { text: `Arrow added: ${a.name} → ${b.name}` } : { text: `${a.name} → ${b.name} already has an arrow.`, note: true };
}

// ---------- Flow ----------
export async function connectSelection(): Promise<{ text: string; note?: boolean }> {
  const sel = pick();
  for (const n of sel) if (!order.includes(n.id)) order.push(n.id);
  const frames = order.map((id) => sel.find((n) => n.id === id)).filter((n): n is SceneNode => !!n && isScreen(n));
  if (frames.length < 2) throw new Error("Select two frames.");
  let made = 0;
  const skipped: string[] = [];
  for (let i = 1; i < frames.length; i++) {
    if (await connectPair(frames[i - 1], frames[i])) made++;
    else skipped.push(`${frames[i - 1].name} → ${frames[i].name}`);
  }
  if (skipped.length) return { text: `${made ? `${made === 1 ? "1 arrow" : `${made} arrows`} added. ` : ""}Already connected, skipped: ${skipped.join(", ")}.`, note: true };
  return { text: made === 1 ? `Arrow added: ${frames[0].name} → ${frames[1].name}` : `${made} arrows added` };
}

/** false = these two frames are already connected (either way round, Q-F2) */
async function connectPair(a: SceneNode, b: SceneNode): Promise<boolean> {
  const exists = figma.currentPage
    .findAllWithCriteria({ types: ["VECTOR"], pluginData: { keys: [K.from] } })
    .some((v) => [v.getPluginData(K.from), v.getPluginData(K.to)].sort().join() === [a.id, b.id].sort().join());
  if (exists) return false;
  const v = figma.createVector();
  v.name = `Flow · ${a.name} → ${b.name}`;
  v.setPluginData(K.kind, "flow");
  v.setPluginData(K.from, a.id);
  v.setPluginData(K.to, b.id);
  v.strokes = solid(FLOW_COLOR);
  v.strokeWeight = 2;
  v.strokeJoin = "ROUND";
  figma.currentPage.appendChild(v);
  await drawArrow(v, a, b);
  return true;
}

async function drawArrow(v: VectorNode, a: SceneNode, b: SceneNode): Promise<void> {
  const pts = route(abs(a), abs(b));
  const key = JSON.stringify(pts);
  if (v.getPluginData(K.route) === key) return; // unchanged: no write, no new documentchange
  const minX = Math.min(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  await v.setVectorNetworkAsync({
    vertices: pts.map((p, i) => ({ x: p.x - minX, y: p.y - minY, strokeCap: i === pts.length - 1 ? "ARROW_LINES" : "NONE" })),
    segments: pts.slice(1).map((_, i) => ({ start: i, end: i + 1 })),
  });
  v.x = minX;
  v.y = minY;
  v.setPluginData(K.route, key);
}

// ---------- Annotation ----------
type Fonts = { mono: FontName; bold: FontName; regular: FontName };
let fontsP: Promise<Fonts> | null = null;
/** The plugin's fonts are Google fonts, so Figma has them; Inter is the fallback. */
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

/** One annotation per selected object (Q-A5). Returns the announcement, e.g. "Annotation 03 added". */
export async function createAnnotations(d: { title: string; text: string; color: string }): Promise<string> {
  const objs = pick();
  if (!objs.length) throw new Error("Select an object first.");
  const f = await fonts();
  const set = await outlineSet(f);
  const c = colorByName(d.color);
  const base = Date.now();
  const cards = objs.map((o, i) => buildAnnotation(o, set, { title: d.title.trim(), text: d.text.trim() }, c, f, base + i));
  await relayout();
  const nums = cards.filter((x) => !x.removed).map((x) => x.getPluginData(K.n));
  return nums.length === 1 ? `Annotation ${nums[0]} added` : `${nums.length} annotations added`;
}

/**
 * Outline = an instance of the "Annotation outline" component set (variant Tab = Top/Right/Bottom/Left),
 * so the tab side can be switched in Figma's properties panel. Card = its own frame. Not grouped, so each
 * can be moved on its own.
 */
function buildAnnotation(target: SceneNode, set: ComponentSetNode, d: { title: string; text: string }, c: AnnotationColor, f: Fonts, created: number): FrameNode {
  const id = `${target.id}@${created}`;
  const outline = set.defaultVariant.createInstance();
  outline.name = "Annotation outline";
  (outline.findOne((n) => n.name === "Outline") as RectangleNode).strokes = solid(c.hex);
  (outline.findOne((n) => n.name === "Tab") as FrameNode).fills = solid(c.hex);
  (outline.findOne((n) => n.name === "Number") as TextNode).fills = solid(c.on);
  tagAnnotation(outline, "outline", id, target, created);

  const card = autoFrame("Card", "VERTICAL", 0, 0, CARD_BODY.fill);
  card.itemSpacing = 0;
  card.counterAxisSizingMode = "FIXED";
  card.resize(CARD_W, card.height);
  card.strokes = solid(c.hex);
  card.strokeWeight = 2;
  card.strokeAlign = "INSIDE";
  card.cornerRadius = 8;
  card.clipsContent = true;
  const head = autoFrame("Header", "HORIZONTAL", 16, 8, c.hex);
  card.appendChild(head);
  head.layoutAlign = "STRETCH";
  head.primaryAxisSizingMode = "FIXED";
  head.itemSpacing = 12;
  head.appendChild(text("Number", f.mono, 32, c.on, "00"));
  if (d.title) {
    const t = text("Title", f.bold, 32, c.on, d.title);
    head.appendChild(t);
    t.layoutGrow = 1;
    t.textAutoResize = "HEIGHT";
  }
  if (d.text) {
    const body = autoFrame("Body", "VERTICAL", 16, 12, null);
    card.appendChild(body);
    body.layoutAlign = "STRETCH";
    body.counterAxisSizingMode = "FIXED";
    const t = text("Text", f.regular, 20, CARD_BODY.text, d.text);
    body.appendChild(t);
    t.layoutAlign = "STRETCH";
    t.textAutoResize = "HEIGHT";
  }
  tagAnnotation(card, "card", id, target, created);
  card.setPluginData(K.title, d.title);
  card.setPluginData(K.text, d.text);
  card.setPluginData(K.color, c.name);

  for (const n of [outline, card]) figma.currentPage.appendChild(n);
  glueOutline(outline, abs(target));
  // First placement: right of the top-level frame (Q-A4), level with the object, below cards already there.
  const t = abs(topLevel(target));
  const x = t.x + t.width + CARD_GAP_X;
  const column = figma.currentPage
    .findAllWithCriteria({ types: ["FRAME"], pluginData: { keys: [K.ann] } })
    .filter((n) => n !== card && n.getPluginData(K.kind) === "card" && n.x === x);
  move(card, x, placeCard(abs(target).y, card.height, column.map((n) => ({ y: n.y, height: n.height }))));
  card.setPluginData(K.objPos, posKey(abs(target)));
  return card;
}

function tagAnnotation(n: SceneNode, kind: "outline" | "card", id: string, target: SceneNode, created: number): void {
  n.setPluginData(K.kind, kind);
  n.setPluginData(K.ann, id);
  n.setPluginData(K.target, target.id);
  n.setPluginData(K.created, String(created));
}

type Side = "Top" | "Right" | "Bottom" | "Left";
/** Bump when the outline style changes: existing sets are restyled in place, so their instances update too. */
const OUTLINE_STYLE = "2";

/** The "Annotation outline" component set, made once per file on its own page. */
async function outlineSet(f: Fonts): Promise<ComponentSetNode> {
  const setId = figma.root.getPluginData(K.outlineSet);
  const existing = setId ? await figma.getNodeByIdAsync(setId) : null;
  if (existing && existing.type === "COMPONENT_SET" && !existing.removed) {
    if (existing.getPluginData(K.style) !== OUTLINE_STYLE) {
      for (const v of existing.children as ComponentNode[]) {
        const side = /Tab=(\w+)/.exec(v.name)?.[1] as Side | undefined;
        if (side) styleVariant(v, side);
      }
      existing.setPluginData(K.style, OUTLINE_STYLE);
    }
    return existing;
  }
  const page = figma.createPage();
  page.name = "Annotation components";
  const variants = (["Top", "Right", "Bottom", "Left"] as const).map((side, i) => {
    const comp = figma.createComponent();
    comp.name = `Tab=${side}`;
    comp.resize(200, 120);
    comp.x = i * 360;
    comp.fills = [];
    comp.clipsContent = false; // the tab sits outside the outline
    const outline = part(figma.createRectangle(), "Outline");
    comp.appendChild(outline);
    outline.resize(200, 120);
    outline.fills = [];
    outline.strokes = solid(ANNOTATION_COLORS[0].hex);
    outline.constraints = { horizontal: "STRETCH", vertical: "STRETCH" };
    const tab = autoFrame("Tab", "HORIZONTAL", 0, 0, ANNOTATION_COLORS[0].hex);
    tab.appendChild(text("Number", f.mono, 32, ANNOTATION_COLORS[0].on, "01"));
    comp.appendChild(tab);
    page.appendChild(comp);
    styleVariant(comp, side);
    return comp;
  });
  const set = figma.combineAsVariants(variants, page);
  set.name = "Annotation outline";
  set.setPluginData(K.kind, "component");
  set.setPluginData(K.style, OUTLINE_STYLE);
  const key = set.addComponentProperty("Number", "TEXT", "01");
  for (const v of set.children as ComponentNode[]) (v.findOne((n) => n.name === "Number") as TextNode).componentPropertyReferences = { characters: key };
  figma.root.setPluginData(K.outlineSet, set.id);
  return set;
}

/**
 * Outline 4px, radius 8; tab radius 6. Where tab and outline meet, both are square: the outline corner
 * at the tab and the tab's two corners on the outline side. Fonts must be loaded.
 */
function styleVariant(comp: ComponentNode, side: Side): void {
  const outline = comp.findChild((n) => n.name === "Outline") as RectangleNode;
  const tab = comp.findChild((n) => n.name === "Tab") as FrameNode;
  (tab.children[0] as TextNode).fontSize = 32;
  tab.paddingLeft = tab.paddingRight = 12;
  tab.paddingTop = tab.paddingBottom = 4;
  outline.strokeWeight = 4;
  outline.strokeAlign = "INSIDE"; // the tab then sits flush against the visible stroke
  const R = 8;
  const r = 6;
  const corner = { Top: "topLeftRadius", Left: "topLeftRadius", Right: "topRightRadius", Bottom: "bottomRightRadius" } as const;
  outline.topLeftRadius = outline.topRightRadius = outline.bottomLeftRadius = outline.bottomRightRadius = R;
  outline[corner[side]] = 0;
  const square = {
    Top: ["bottomLeftRadius", "bottomRightRadius"],
    Bottom: ["topLeftRadius", "topRightRadius"],
    Left: ["topRightRadius", "bottomRightRadius"],
    Right: ["topLeftRadius", "bottomLeftRadius"],
  } as const;
  tab.topLeftRadius = tab.topRightRadius = tab.bottomLeftRadius = tab.bottomRightRadius = r;
  for (const k of square[side]) tab[k] = 0;
  const W = comp.width;
  const H = comp.height;
  const pos = {
    Top: { x: 0, y: -tab.height, h: "MIN", v: "MIN" },
    Right: { x: W, y: 0, h: "MAX", v: "MIN" },
    Bottom: { x: W - tab.width, y: H, h: "MAX", v: "MAX" },
    Left: { x: -tab.width, y: 0, h: "MIN", v: "MIN" },
  }[side];
  tab.x = pos.x;
  tab.y = pos.y;
  tab.constraints = { horizontal: pos.h as ConstraintType, vertical: pos.v as ConstraintType };
}

// ---------- re-layout: arrows follow frames, annotations follow objects and renumber ----------
let queue: Promise<void> = Promise.resolve();
let queued = false;
let reportError: (e: unknown) => void = () => {};

/** Serialised: a call while a pass is waiting joins it instead of queueing another. */
export function relayout(): Promise<void> {
  if (queued) return queue;
  queued = true;
  const p = queue.then(() => {
    queued = false;
    return layoutPage();
  });
  queue = p.catch(() => {});
  return p;
}
const relayoutInBackground = () => void relayout().catch(reportError);

/** Call once, after figma.loadAllPagesAsync() (required for documentchange with dynamic-page access). */
export function start(onError: (e: unknown) => void): void {
  reportError = onError;
  order = pick().map((n) => n.id);
  figma.on("documentchange", (e) => {
    const relevant = e.documentChanges.some(
      (c) =>
        c.type === "DELETE" ||
        (c.type === "PROPERTY_CHANGE" && !("removed" in c.node && c.node.removed) && !isOurs(c.node) && c.properties.some((p) => GEOMETRY.includes(p))),
    );
    if (relevant) relayoutInBackground();
  });
  figma.on("currentpagechange", () => {
    order = pick().map((n) => n.id);
    relayoutInBackground();
  });
  relayoutInBackground();
}

async function layoutPage(): Promise<void> {
  const page = figma.currentPage;
  for (const v of page.findAllWithCriteria({ types: ["VECTOR"], pluginData: { keys: [K.from] } })) {
    const a = await live(v.getPluginData(K.from));
    const b = await live(v.getPluginData(K.to));
    if (!a || !b) v.remove(); // Q-F3: a connected frame was deleted
    else await drawArrow(v, a, b);
  }

  // Annotations: outline instance + card, linked by `ann`. Either may be deleted on its own.
  type Item = { id: string; target: SceneNode; top: SceneNode; created: number; outline?: InstanceNode; card?: FrameNode };
  const items = new Map<string, Item>();
  for (const n of page.findAllWithCriteria({ types: ["INSTANCE", "FRAME"], pluginData: { keys: [K.ann] } })) {
    const target = await live(n.getPluginData(K.target));
    if (!target) {
      n.remove(); // Q-F3: the annotated object was deleted
      continue;
    }
    const id = n.getPluginData(K.ann);
    const it = items.get(id) ?? { id, target, top: topLevel(target), created: Number(n.getPluginData(K.created)) };
    if (n.type === "INSTANCE") it.outline = n;
    else it.card = n;
    items.set(id, it);
  }
  if (!items.size) return;
  await fonts(); // texts are rewritten when numbers change

  const byTop = new Map<string, Item[]>();
  for (const it of items.values()) byTop.set(it.top.id, [...(byTop.get(it.top.id) ?? []), it]);
  for (const list of byTop.values()) {
    list.sort((a, b) => a.created - b.created);
    // Numbers per top-level frame (Q-A2), always 1..n so a deleted one renumbers the rest (Q-A3).
    list.forEach(({ target, outline, card }, i) => {
      const n = pad2(i + 1);
      const r = abs(target);
      if (outline) {
        outline.setPluginData(K.n, n);
        setName(outline, `Annotation ${n} · outline`);
        const prop = Object.keys(outline.componentProperties).find((k) => k.startsWith("Number"));
        if (prop && outline.componentProperties[prop].value !== n) outline.setProperties({ [prop]: n });
        glueOutline(outline, r);
      }
      if (card) {
        card.setPluginData(K.n, n);
        setName(card, `Annotation ${n}`);
        const num = (card.findChild((x) => x.name === "Header") as FrameNode | null)?.children[0] as TextNode | undefined;
        if (num && num.characters !== n) num.characters = n;
        // The card follows its object by the same offset, so wherever the user put it is kept.
        const prev = card.getPluginData(K.objPos);
        if (prev && prev !== posKey(r)) {
          const [px, py] = prev.split(",").map(Number);
          move(card, card.x + r.x - px, card.y + r.y - py);
        }
        card.setPluginData(K.objPos, posKey(r));
      }
    });
  }
}

/** The outline hugs the object: position and size follow it. */
function glueOutline(o: InstanceNode, r: Rect): void {
  const w = Math.max(1, r.width + 2 * OUTLINE_GAP);
  const h = Math.max(1, r.height + 2 * OUTLINE_GAP);
  if (o.width !== w || o.height !== h) o.resize(w, h);
  move(o, r.x - OUTLINE_GAP, r.y - OUTLINE_GAP);
}

const posKey = (r: Rect) => `${r.x},${r.y}`;

// ---------- docs ----------

/** Annotations whose object lies inside `root` (the Doc frame), in number order. */
export async function annotationsIn(root: SceneNode): Promise<Annotation[]> {
  let page: BaseNode | null = root;
  while (page && page.type !== "PAGE") page = page.parent;
  if (!page) return [];
  await (page as PageNode).loadAsync();
  const out: Annotation[] = [];
  for (const card of (page as PageNode).findAllWithCriteria({ pluginData: { keys: [K.ann] } })) {
    if (card.getPluginData(K.kind) !== "card") continue;
    let p = await figma.getNodeByIdAsync(card.getPluginData(K.target));
    while (p && p !== root) p = p.parent;
    if (p) out.push({ n: card.getPluginData(K.n), title: cardText(card, "Title", K.title), text: cardText(card, "Text", K.text) });
  }
  return out.sort((a, b) => a.n.localeCompare(b.n, undefined, { numeric: true }));
}

/** The text as edited on the canvas; the plugin data written at creation when the layer is gone. */
function cardText(card: SceneNode, layer: string, key: string): string {
  const t = "findOne" in card ? card.findOne((x) => x.type === "TEXT" && x.name === layer) : null;
  return t ? (t as TextNode).characters : card.getPluginData(key);
}

// ---------- helpers ----------
/** The node if it still exists on the current page, else null. */
async function live(id: string): Promise<SceneNode | null> {
  const n = id ? await figma.getNodeByIdAsync(id) : null;
  if (!n || ("removed" in n && n.removed) || n.type === "PAGE" || n.type === "DOCUMENT") return null;
  let p: BaseNode | null = n;
  while (p && p.type !== "PAGE") p = p.parent;
  return p === figma.currentPage ? (n as SceneNode) : null;
}

/** Outermost frame-like ancestor below the page or a section; the object itself when there is none. */
function topLevel(n: SceneNode): SceneNode {
  let top = n;
  for (let p = n.parent; p && p.type !== "PAGE" && p.type !== "SECTION"; p = p.parent) if (FRAME_LIKE.includes(p.type)) top = p as SceneNode;
  return top;
}

function abs(n: SceneNode): Rect {
  const b = n.absoluteBoundingBox;
  if (b) return b;
  const [[, , x], [, , y]] = n.absoluteTransform;
  return { x, y, width: n.width, height: n.height };
}

function move(n: SceneNode, x: number, y: number): void {
  if (n.x !== x) n.x = x;
  if (n.y !== y) n.y = y;
}
function setName(n: SceneNode, name: string): void {
  if (n.name !== name) n.name = name;
}

function solid(hex: string): SolidPaint[] {
  const c = (i: number) => parseInt(hex.slice(i, i + 2), 16) / 255;
  return [{ type: "SOLID", color: { r: c(1), g: c(3), b: c(5) } }];
}

function part<T extends SceneNode>(n: T, name: string): T {
  n.name = name;
  n.setPluginData(K.kind, "part");
  return n;
}

function autoFrame(name: string, dir: "HORIZONTAL" | "VERTICAL", padX: number, padY: number, fill: string | null): FrameNode {
  const f = part(figma.createFrame(), name);
  f.layoutMode = dir;
  f.primaryAxisSizingMode = "AUTO";
  f.counterAxisSizingMode = "AUTO";
  f.paddingLeft = f.paddingRight = padX;
  f.paddingTop = f.paddingBottom = padY;
  f.itemSpacing = 8;
  f.fills = fill ? solid(fill) : [];
  return f;
}

function text(name: string, font: FontName, size: number, color: string, chars: string): TextNode {
  const t = part(figma.createText(), name);
  t.fontName = font;
  t.fontSize = size;
  t.fills = solid(color);
  t.characters = chars;
  return t;
}
