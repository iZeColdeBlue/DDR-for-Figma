// Companion tab on the canvas (design/handover-03 §4): Flow arrows and numbered annotations, plus the
// Companion's clientStorage. Touches the `figma` global, like figmaHost.ts; the geometry is in companion/geometry.ts.
// figma.createConnector() is FigJam-only, so arrows are the plugin's own vectors (HANDOFF-03 §4.1).
import { ANNOTATION_COLORS, CARD_BODY, FLOW_COLOR, colorByName, type AnnotationColor } from "../companion/colors";
import { CARD_GAP_X, OUTLINE_GAP, follow, pad2, placeCard, route, type Point, type Rect } from "../companion/geometry";
import type { Annotation } from "../types";
import { annotationColumnFor, roleOf } from "./docHost";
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
  cardPos: "fds.cardPos",
  outlineSet: "fds.outlineSet",
  cardComp: "fds.cardComp",
  compVersion: "fds.compVersion",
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
  moveAbs(v, minX, minY);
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
  const f = await step("Couldn't load the annotation fonts", fonts);
  const comps = await step("Couldn't set up the annotation components", () => components(f));
  const c = colorByName(d.color);
  const base = Date.now();
  const cards = await step("Couldn't draw the annotation", () =>
    objs.map((o, i) => buildAnnotation(o, comps, { title: d.title.trim(), text: d.text.trim() }, c, base + i)),
  );
  await step("The annotation was added, but numbering failed", relayout);
  const nums = cards.filter((x) => !x.removed).map((x) => x.getPluginData(K.n));
  return nums.length === 1 ? `Annotation ${nums[0]} added` : `${nums.length} annotations added`;
}

/**
 * Outline = an instance of the "Annotation outline" set (variants Tab = Top/Right/Bottom/Left and Color),
 * card = an instance of the "Annotation card" set (variant Color; properties Number, Title, Show title, Text),
 * so tab side and colour can be switched in Figma's properties panel. Not grouped: each can be moved on its own.
 */
function buildAnnotation(target: SceneNode, comps: Comps, d: { title: string; text: string }, c: AnnotationColor, created: number): InstanceNode {
  const id = `${target.id}@${created}`;
  const outline = variant(comps.outline, { Tab: "Top", Color: c.name }).createInstance();
  outline.name = "Annotation outline";
  tagAnnotation(outline, "outline", id, target, created);

  const card = variant(comps.card, { Color: c.name }).createInstance();
  fillCard(card, d.title, d.text);
  tagAnnotation(card, "card", id, target, created);
  card.setPluginData(K.title, d.title);
  card.setPluginData(K.text, d.text);
  card.setPluginData(K.color, c.name);

  figma.currentPage.appendChild(outline);
  glueOutline(outline, abs(target));
  // Inside a Screen section's slot: the card goes into that section's annotation column (HANDOFF-04 §6.4).
  const col = annotationColumnFor(target);
  if (col) {
    col.appendChild(card);
    card.layoutSizingHorizontal = "FILL";
    return card;
  }
  figma.currentPage.appendChild(card);
  // First placement: right of the top-level frame (Q-A4), level with the object, below cards already there.
  const t = abs(topLevel(target));
  const x = t.x + t.width + CARD_GAP_X;
  const column = figma.currentPage
    .findAllWithCriteria({ types: ["FRAME", "INSTANCE"], pluginData: { keys: [K.ann] } })
    .filter((n) => n !== card && n.getPluginData(K.kind) === "card" && absPos(n).x === x);
  moveAbs(card, x, placeCard(abs(target).y, card.height, column.map((n) => ({ y: absPos(n).y, height: n.height }))));
  card.setPluginData(K.objPos, posKey(abs(target)));
  card.setPluginData(K.cardPos, posKey(absPos(card)));
  return card;
}

/** Title shows only when given; an empty note hides the body (a visibility override, not a property). */
function fillCard(card: InstanceNode, title: string, text: string): void {
  setProps(card, { Title: title || " ", "Show title": !!title, Text: text || " " });
  const body = card.findOne((n) => n.name === "Body");
  if (body && body.visible !== !!text) body.visible = !!text;
}

function tagAnnotation(n: SceneNode, kind: "outline" | "card", id: string, target: SceneNode, created: number): void {
  n.setPluginData(K.kind, kind);
  n.setPluginData(K.ann, id);
  n.setPluginData(K.target, target.id);
  n.setPluginData(K.created, String(created));
}

type Side = "Top" | "Right" | "Bottom" | "Left";
type Comps = { outline: ComponentSetNode; card: ComponentSetNode };
/** Bump when the components change: both sets are rebuilt and every annotation is moved onto them. */
const COMP_VERSION = "3";

/** The variant with these values, else the default one. */
function variant(set: ComponentSetNode, want: Record<string, string>): ComponentNode {
  const match = (set.children as ComponentNode[]).find((v) => Object.keys(want).every((k) => v.variantProperties?.[k] === want[k]));
  return match ?? set.defaultVariant;
}

/** The two component sets, made once per file on the "Annotation components" page. */
async function components(f: Fonts): Promise<Comps> {
  const get = async (k: string) => {
    const id = figma.root.getPluginData(k);
    const n = id ? await figma.getNodeByIdAsync(id) : null;
    return n && !("removed" in n && n.removed) ? n : null;
  };
  const oldOutline = await get(K.outlineSet);
  const oldCard = await get(K.cardComp);
  if (oldOutline?.type === "COMPONENT_SET" && oldCard?.type === "COMPONENT_SET" && figma.root.getPluginData(K.compVersion) === COMP_VERSION)
    return { outline: oldOutline, card: oldCard };

  // (Re)build. Files from before have a one-colour outline set and a card component without Color.
  let page = figma.root.children.find((p) => p.name === "Annotation components");
  if (!page) {
    page = figma.createPage();
    page.name = "Annotation components";
  }
  const comps = { outline: outlineSet(f, page), card: cardSet(f, page) };
  comps.card.y = comps.outline.y + comps.outline.height + 200;
  migrate(comps);
  for (const n of [oldOutline, oldCard]) if (n && "remove" in n) n.remove();
  figma.root.setPluginData(K.outlineSet, comps.outline.id);
  figma.root.setPluginData(K.cardComp, comps.card.id);
  figma.root.setPluginData(K.compVersion, COMP_VERSION);
  return comps;
}

/** Move every annotation in the file onto the new sets, keeping its colour, tab side, title and note. */
function migrate(comps: Comps): void {
  const all = figma.root.findAllWithCriteria({ types: ["INSTANCE", "FRAME"], pluginData: { keys: [K.ann] } });
  const colorOf = new Map<string, string>();
  for (const n of all) if (n.getPluginData(K.kind) === "card") colorOf.set(n.getPluginData(K.ann), colorByName(n.getPluginData(K.color)).name);
  for (const i of all) {
    if (i.type !== "INSTANCE") continue; // cards from before the card component stay plain frames
    const color = colorOf.get(i.getPluginData(K.ann)) ?? ANNOTATION_COLORS[0].name;
    if (i.getPluginData(K.kind) === "outline") {
      i.swapComponent(variant(comps.outline, { Tab: String(prop(i, "Tab") ?? "Top"), Color: color }));
      i.resetOverrides(); // the old per-instance colour overrides would hide the Color variant
    } else {
      const title = String(prop(i, "Title") ?? i.getPluginData(K.title)).trim();
      const text = String(prop(i, "Text") ?? i.getPluginData(K.text)).trim();
      const showTitle = prop(i, "Show title") !== false;
      i.swapComponent(variant(comps.card, { Color: color }));
      i.resetOverrides();
      fillCard(i, showTitle ? title : "", text);
    }
  }
}

/** A property value by name ("Title"), whatever key suffix Figma gave it; undefined when unreadable. */
function prop(i: InstanceNode, name: string): string | boolean | undefined {
  const props = i.componentProperties as ComponentProperties | undefined;
  if (!props) return undefined;
  const k = Object.keys(props).find((x) => x.split("#")[0] === name);
  return k ? (props[k].value as string | boolean) : undefined;
}

/** Variants Tab × Color. The Number text property is shared by all. */
function outlineSet(f: Fonts, page: PageNode): ComponentSetNode {
  const variants: ComponentNode[] = [];
  ANNOTATION_COLORS.forEach((c, row) =>
    (["Top", "Right", "Bottom", "Left"] as const).forEach((side, col) => {
      const comp = figma.createComponent();
      comp.name = `Tab=${side}, Color=${c.name}`;
      comp.resize(200, 120);
      comp.x = col * 360;
      comp.y = row * 260;
      comp.fills = [];
      comp.clipsContent = false; // the tab sits outside the outline
      const outline = part(figma.createRectangle(), "Outline");
      comp.appendChild(outline);
      outline.resize(200, 120);
      outline.fills = [];
      outline.strokes = solid(c.hex);
      outline.constraints = { horizontal: "STRETCH", vertical: "STRETCH" };
      const tab = autoFrame("Tab", "HORIZONTAL", 0, 0, c.hex);
      tab.appendChild(text("Number", f.mono, 32, c.on, "01"));
      comp.appendChild(tab);
      page.appendChild(comp);
      styleVariant(comp, side);
      variants.push(comp);
    }),
  );
  const set = figma.combineAsVariants(variants, page);
  set.name = "Annotation outline";
  set.setPluginData(K.kind, "component");
  const key = set.addComponentProperty("Number", "TEXT", "01");
  for (const v of set.children as ComponentNode[]) (v.findOne((n) => n.name === "Number") as TextNode).componentPropertyReferences = { characters: key };
  return set;
}

/** Variant Color; properties Number, Title, Show title, Text. Fonts must be loaded. */
function cardSet(f: Fonts, page: PageNode): ComponentSetNode {
  const variants = ANNOTATION_COLORS.map((c, i) => {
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
    head.appendChild(text("Number", f.mono, 32, c.on, "01"));
    const title = text("Title", f.bold, 32, c.on, "Title");
    head.appendChild(title);
    title.layoutGrow = 1;
    title.textAutoResize = "HEIGHT";
    const body = autoFrame("Body", "VERTICAL", 16, 12, null);
    card.appendChild(body);
    body.layoutAlign = "STRETCH";
    body.counterAxisSizingMode = "FIXED";
    const t = text("Text", f.regular, 20, CARD_BODY.text, "Description");
    body.appendChild(t);
    t.layoutAlign = "STRETCH";
    t.textAutoResize = "HEIGHT";
    page.appendChild(card);
    card.x = i * (CARD_W + 40);
    const comp = figma.createComponentFromNode(card);
    comp.name = `Color=${c.name}`;
    return comp;
  });
  const set = figma.combineAsVariants(variants, page);
  set.name = "Annotation card";
  set.setPluginData(K.kind, "component");
  const num = set.addComponentProperty("Number", "TEXT", "01");
  const title = set.addComponentProperty("Title", "TEXT", "Title");
  const show = set.addComponentProperty("Show title", "BOOLEAN", true);
  const note = set.addComponentProperty("Text", "TEXT", "Description");
  for (const v of set.children as ComponentNode[]) {
    // children by name: createComponentFromNode may hand back new nodes
    const find = (name: string) => v.findOne((n) => n.name === name) as TextNode;
    find("Number").componentPropertyReferences = { characters: num };
    find("Title").componentPropertyReferences = { characters: title, visible: show };
    find("Text").componentPropertyReferences = { characters: note };
  }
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
const relayoutInBackground = () => void step("Couldn't update the arrows and annotation numbers", relayout).catch(reportError);

/** Runs f and names the step in its error: Figma's own messages (e.g. "cannot convert to object") don't say what failed. */
async function step<T>(what: string, f: () => T | Promise<T>): Promise<T> {
  try {
    return await f();
  } catch (e) {
    const where = e instanceof Error && e.stack ? [...e.stack.matchAll(/at ([\w.<>]+)/g)].slice(0, 3).map((m) => m[1]) : [];
    throw new Error(`${what}. Figma said: ${e instanceof Error ? e.message : String(e)}${where.length ? ` (in ${where.join(" ← ")})` : ""}`);
  }
}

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

  // Annotations: outline instance + card, linked by `ann`.
  type Item = { id: string; target: SceneNode; top: SceneNode; created: number; outline?: InstanceNode; card?: InstanceNode | FrameNode };
  const items = new Map<string, Item>();
  for (const n of page.findAllWithCriteria({ types: ["INSTANCE", "FRAME"], pluginData: { keys: [K.ann] } })) {
    const target = await live(n.getPluginData(K.target));
    if (!target) {
      n.remove(); // Q-F3: the annotated object was deleted
      continue;
    }
    const id = n.getPluginData(K.ann);
    const it = items.get(id) ?? { id, target, top: topLevel(target), created: Number(n.getPluginData(K.created)) };
    if (n.getPluginData(K.kind) === "outline") it.outline = n as InstanceNode;
    else it.card = n;
    items.set(id, it);
  }
  // Deleting either half deletes the annotation, so the rest renumber.
  for (const it of [...items.values()])
    if (!it.outline || !it.card) {
      it.outline?.remove();
      it.card?.remove();
      items.delete(it.id);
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
        setProps(outline, { Number: n });
        glueOutline(outline, r);
      }
      if (card) {
        card.setPluginData(K.n, n);
        setName(card, `Annotation ${n}`);
        if (card.type === "INSTANCE") setProps(card, { Number: n });
        else {
          // cards made before the card component: a plain frame
          const num = (card.findChild((x) => x.name === "Header") as FrameNode | null)?.children[0] as TextNode | undefined;
          if (num && num.characters !== n) num.characters = n;
        }
        if (inColumn(card)) return; // auto layout places it; sorted below
        // The card follows its object by the same offset, so wherever the user put it is kept. Not when it
        // already moved along (both inside a moved section), else it would move twice.
        const now = absPos(card);
        const objPrev = parsePos(card.getPluginData(K.objPos));
        const d = objPrev && follow(objPrev, r, parsePos(card.getPluginData(K.cardPos)) ?? now, now);
        if (d) moveAbs(card, now.x + d.x, now.y + d.y);
        setData(card, K.objPos, posKey(r));
        setData(card, K.cardPos, posKey(absPos(card)));
      }
    });
  }
  sortColumns([...items.values()].flatMap((it) => (it.card ? [it.card] : [])));
}

/** Cards in a Screen section's annotation column, in number order. */
const inColumn = (card: SceneNode) => !!card.parent && roleOf(card.parent) === "annotations";
function sortColumns(cards: SceneNode[]): void {
  const byN = (a: SceneNode, b: SceneNode) => a.getPluginData(K.n).localeCompare(b.getPluginData(K.n), undefined, { numeric: true });
  for (const col of new Set(cards.filter(inColumn).map((c) => c.parent as FrameNode))) {
    const now = col.children.filter((c) => c.getPluginData(K.kind) === "card");
    const sorted = [...now].sort(byN);
    if (sorted.some((c, i) => c !== now[i])) for (const c of sorted) col.appendChild(c);
  }
}

/** The outline hugs the object: position and size follow it. */
function glueOutline(o: InstanceNode, r: Rect): void {
  const w = Math.max(1, r.width + 2 * OUTLINE_GAP);
  const h = Math.max(1, r.height + 2 * OUTLINE_GAP);
  if (o.width !== w || o.height !== h) o.resize(w, h);
  moveAbs(o, r.x - OUTLINE_GAP, r.y - OUTLINE_GAP);
}

const posKey = (r: Point) => `${r.x},${r.y}`;
const parsePos = (s: string): Point | null => {
  if (!s) return null;
  const [x, y] = s.split(",").map(Number);
  return { x, y };
};
function setData(n: SceneNode, k: string, v: string): void {
  if (n.getPluginData(k) !== v) n.setPluginData(k, v);
}

/** Set component properties by name ("Number"), whatever key suffix Figma gave them; skips unchanged ones. */
function setProps(i: InstanceNode, v: Record<string, string | boolean>): void {
  const p: Record<string, string | boolean> = {};
  const props = i.componentProperties as ComponentProperties | undefined;
  if (!props) {
    // No readable properties (main component deleted, or pasted from another file): set the named texts directly.
    for (const name of Object.keys(v)) {
      const t = i.findOne((n) => n.type === "TEXT" && n.name === name) as TextNode | null;
      const val = v[name];
      if (t && typeof val === "string" && t.characters !== val) t.characters = val;
    }
    return;
  }
  for (const k of Object.keys(props)) {
    const name = k.split("#")[0];
    if (Object.prototype.hasOwnProperty.call(v, name) && props[k].value !== v[name]) p[k] = v[name];
  }
  if (Object.keys(p).length) i.setProperties(p);
}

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
    const path: string[] = [];
    let p = await figma.getNodeByIdAsync(card.getPluginData(K.target));
    for (; p && p !== root; p = p.parent) path.push(p.id);
    if (p) out.push({ n: card.getPluginData(K.n), title: cardText(card, "Title", K.title), text: cardText(card, "Text", K.text), path });
  }
  return out.sort((a, b) => a.n.localeCompare(b.n, undefined, { numeric: true }));
}

/** The text as edited on the canvas; the plugin data written at creation when the layer is gone. */
function cardText(card: SceneNode, layer: string, key: string): string {
  const t = "findOne" in card ? card.findOne((x) => x.type === "TEXT" && x.name === layer) : null;
  // a hidden layer (Show title/Show text off on the card component) holds a placeholder, not content
  return t ? (t.visible ? (t as TextNode).characters.trim() : "") : card.getPluginData(key);
}

/** Nodes the plugin draws (arrows, outlines, cards, its components): never part of a doc's content. */
export const isPluginNode = (n: SceneNode): boolean => !!n.getPluginData(K.kind);

/**
 * PNG of `n` with the annotation outlines of objects inside it drawn on top. The outlines live on the page,
 * not in the frame, so this exports a temporary group of copies and removes it again; the canvas is untouched.
 */
export async function exportWithOutlines(n: SceneNode, settings: ExportSettingsImage): Promise<Uint8Array> {
  let page: BaseNode | null = n;
  while (page && page.type !== "PAGE") page = page.parent;
  // shortcut: sections can't be grouped, so a filled section exports without outlines; upgrade if docs need it
  if (!page || n.type === "SECTION") return n.exportAsync(settings);
  const outlines: SceneNode[] = [];
  for (const o of (page as PageNode).findAllWithCriteria({ types: ["INSTANCE"], pluginData: { keys: [K.ann] } })) {
    if (o.getPluginData(K.kind) !== "outline" || o.removed || within(o, n)) continue; // one inside n is exported with it already
    const t = await figma.getNodeByIdAsync(o.getPluginData(K.target));
    if (t && within(t, n)) outlines.push(o);
  }
  if (!outlines.length) return n.exportAsync(settings);
  const copies: SceneNode[] = [];
  try {
    for (const src of [n, ...outlines]) {
      const c = src.clone();
      (page as PageNode).appendChild(c);
      c.setPluginData(K.ann, ""); // so the numbering pass doesn't take a copy for an annotation
      c.setPluginData("fds.docId", ""); // nor the docs list for a doc
      moveAbs(c, absPos(src).x, absPos(src).y);
      copies.push(c);
    }
    const g = figma.group(copies, page as PageNode);
    g.name = "Spud export (temporary)";
    g.setPluginData(K.kind, "export");
    return await g.exportAsync(settings);
  } finally {
    for (const c of copies) if (!c.removed) c.remove(); // the emptied group goes with them
  }
}

function within(n: BaseNode, ancestor: BaseNode): boolean {
  for (let p: BaseNode | null = n; p; p = p.parent) if (p === ancestor) return true;
  return false;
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

/** Top-left in page coordinates (x/y are relative to the parent, e.g. a section). */
function absPos(n: SceneNode): Point {
  const [[, , x], [, , y]] = n.absoluteTransform;
  return { x, y };
}
/** Move to a page position, whatever the parent. */
function moveAbs(n: SceneNode, x: number, y: number): void {
  const a = absPos(n);
  move(n, n.x + x - a.x, n.y + y - a.y);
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
