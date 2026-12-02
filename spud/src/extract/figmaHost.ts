// The ONLY place that touches the `figma` global (blueprint §4). Everything here is Figma I/O:
// plugin data, clientStorage, selection, snapshotting nodes into NodeLike, PNG export, UI messaging.
import type { NodeLike, TextSegmentLike } from "./nodeLike";
import { DEFAULT_FILE_CONFIG, DEFAULT_USER_CONFIG, type DocDetails, type DocInfo, type NewDoc, type FileConfig, type MainToUI, type SelectionInfo, type UIToMain, type UserConfig } from "../messages";
import { slugify, uniqueRelPath } from "../paths";
import { uuid } from "../uuid";
import { annotationsIn, exportWithOutlines, isPluginNode } from "./companionHost";
import { PD as DOC, buildDocFrame, fixSectionIds, insideDoc, isBuilt, readDetails, roleOf, sectionOf, syncHints, writeDetails } from "./docHost";

const PD = { docId: "fds.docId", relPath: "fds.relPath", nodeId: "fds.nodeId" } as const;
/** Storage keys. File config: figma.root plugin data. Token + per-file user state: clientStorage. */
const KEY = {
  fileConfig: "fds.config",
  fileId: "fds.fileId",
  token: "fds.token",
  tokenExpires: "fds.tokenExpires",
  user: (fileId: string) => `fds.user:${fileId}`,
  legacySettings: "fds.settings", // pre-split: everything incl. token in clientStorage
} as const;
const DOC_TYPES = ["FRAME", "SECTION", "COMPONENT"] as const;
const isDocType = (t: string) => (DOC_TYPES as readonly string[]).includes(t);

export const host = {
  showUI(html: string): void {
    figma.showUI(html, { width: 468, height: 760 });
  },
  onMessage(handler: (m: UIToMain) => void): void {
    figma.ui.onmessage = (m: unknown) => handler(m as UIToMain);
  },
  post(m: MainToUI): void {
    figma.ui.postMessage(m);
  },
  onSelectionChange(cb: () => void): void {
    figma.on("selectionchange", cb);
  },

  // ----- config: file part in the file, token + overrides on this computer only -----
  /** Stable per-file id for per-user keys (figma.fileKey is not available to public plugins). */
  fileId(): string {
    let id = figma.root.getPluginData(KEY.fileId);
    if (!id) {
      id = uuid();
      figma.root.setPluginData(KEY.fileId, id);
    }
    return id;
  },
  async loadConfig(): Promise<{ file: FileConfig; user: UserConfig; fileId: string }> {
    const raw = figma.root.getPluginData(KEY.fileConfig);
    let file: FileConfig = raw ? { ...DEFAULT_FILE_CONFIG, ...JSON.parse(raw) } : { ...DEFAULT_FILE_CONFIG };
    let token = ((await figma.clientStorage.getAsync(KEY.token)) as string | undefined) ?? "";
    // One-time migration from the old all-in-clientStorage settings.
    const legacy = (await figma.clientStorage.getAsync(KEY.legacySettings)) as
      | { owner?: string; repo?: string; branch?: string; docsFolder?: string; token?: string }
      | undefined;
    if (legacy) {
      if (!token && legacy.token) await figma.clientStorage.setAsync(KEY.token, (token = legacy.token));
    }
    const per = (await figma.clientStorage.getAsync(KEY.user(this.fileId()))) as Partial<UserConfig> | undefined;
    const tokenExpires = ((await figma.clientStorage.getAsync(KEY.tokenExpires)) as string | undefined) ?? "";
    return { file, user: { ...DEFAULT_USER_CONFIG, ...(per ?? {}), token, tokenExpires }, fileId: this.fileId() };
  },
  /**
   * One-time migration of the old repo settings into this file. Call only once the file is known to have
   * Docs (a new file must start with onboarding), and after the UI is up: knowing that needs every page loaded.
   */
  async migrateLegacyFile(): Promise<FileConfig | null> {
    if (figma.root.getPluginData(KEY.fileConfig)) return null;
    const legacy = (await figma.clientStorage.getAsync(KEY.legacySettings)) as
      | { owner?: string; repo?: string; branch?: string; docsFolder?: string }
      | undefined;
    if (!legacy?.owner || !legacy.repo) return null;
    const file: FileConfig = { mode: "github", owner: legacy.owner, repo: legacy.repo, branch: legacy.branch ?? "", docsFolder: legacy.docsFolder || "docs" };
    this.saveFileConfig(file);
    return file;
  },
  saveFileConfig(c: FileConfig): void {
    const { mode, owner, repo, branch, docsFolder } = c; // whitelist: nothing else, never a token, goes into the file
    figma.root.setPluginData(KEY.fileConfig, JSON.stringify({ mode, owner, repo, branch, docsFolder }));
  },
  async saveUserConfig(c: UserConfig): Promise<void> {
    const { token, tokenExpires, ...perFile } = c;
    await figma.clientStorage.setAsync(KEY.token, token);
    await figma.clientStorage.setAsync(KEY.tokenExpires, tokenExpires);
    await figma.clientStorage.setAsync(KEY.user(this.fileId()), perFile);
  },

  fileKey(): string | undefined {
    return figma.fileKey ?? undefined;
  },

  // ----- docs -----
  async listDocs(): Promise<DocInfo[]> {
    await figma.loadAllPagesAsync();
    const nodes = figma.root.findAllWithCriteria({ types: [...DOC_TYPES], pluginData: { keys: [PD.docId] } });
    const byId = new Map<string, typeof nodes>();
    for (const n of nodes) {
      const id = n.getPluginData(PD.docId);
      if (!id) continue;
      byId.set(id, [...(byId.get(id) ?? []), n]);
    }
    const out: DocInfo[] = [];
    for (const [docId, group] of byId) {
      const originals = group.filter((n) => n.getPluginData(PD.nodeId) === n.id);
      const keep = group.length === 1 ? group[0] : originals.length === 1 ? originals[0] : group[0];
      for (const n of group) {
        const duplicate = group.length > 1 && n !== keep;
        if (!duplicate && n.getPluginData(PD.nodeId) !== n.id) n.setPluginData(PD.nodeId, n.id);
        let relPath = n.getPluginData(PD.relPath);
        if (!relPath) {
          relPath = uniqueRelPath(slugify(n.name) + ".md", out.map((o) => o.relPath));
          n.setPluginData(PD.relPath, relPath);
        }
        fixSectionIds(n);
        if (n.type === "FRAME") syncHints(n);
        out.push({ docId, nodeId: n.id, name: n.name, page: pageOf(n), relPath, duplicate, ...readDetails(n) });
      }
    }
    return out;
  },

  selection(): SelectionInfo {
    const sel = figma.currentPage.selection;
    if (sel.length !== 1) return null;
    const n = sel[0];
    const docId = "getPluginData" in n ? (n.getPluginData(PD.docId) as string) : "";
    return {
      nodeId: n.id,
      name: n.name,
      type: n.type,
      markable: isDocType(n.type) && !docId && !insideDoc(n, PD.docId),
      docId: docId || undefined,
      inDoc: insideDoc(n, PD.docId) || undefined,
    };
  },

  async markSelection(takenRelPaths: string[]): Promise<{ docId: string; relPath: string }> {
    const sel = figma.currentPage.selection;
    if (sel.length !== 1) throw new Error("Select exactly one frame first.");
    const n = sel[0];
    if (!isDocType(n.type)) throw new Error("Select a frame (or section / component) to mark as a Doc.");
    if (n.getPluginData(PD.docId)) throw new Error("This frame is already a Doc.");
    if (insideDoc(n, PD.docId)) throw new Error("This frame is inside a doc.");
    return markNode(n, takenRelPaths);
  },

  /** New doc (HANDOFF-04 §5.1): build the frame, mark it, select it and zoom to it. */
  async newDoc(d: NewDoc, takenRelPaths: string[]): Promise<void> {
    const frame = await buildDocFrame(d);
    markNode(frame, takenRelPaths);
    figma.currentPage.selection = [frame];
    figma.viewport.scrollAndZoomIntoView([frame]);
  },

  /** Edit details → Save (§7). A new title also moves the file on the next sync (Q-D7). */
  async saveDetails(docId: string, title: string, details: DocDetails, takenRelPaths: string[]): Promise<void> {
    const n = findDocNode(docId);
    const renamed = (isBuilt(n) ? readDetails(n).title : n.name) !== title;
    await writeDetails(n as FrameNode, title, details); // a Mark-as-doc doc of any type only gets plugin data
    if (renamed) n.setPluginData(PD.relPath, uniqueRelPath(slugify(title) + ".md", takenRelPaths));
  },

  async reId(nodeId: string, takenRelPaths: string[]): Promise<void> {
    const n = (await figma.getNodeByIdAsync(nodeId)) as SceneNode | null;
    if (!n || !("setPluginData" in n)) throw new Error("Frame not found.");
    n.setPluginData(PD.docId, uuid());
    n.setPluginData(PD.relPath, uniqueRelPath(slugify(n.name) + ".md", takenRelPaths));
    n.setPluginData(PD.nodeId, n.id);
  },

  async focus(docId: string): Promise<void> {
    const n = findDocNode(docId);
    await figma.setCurrentPageAsync(pageNodeOf(n));
    figma.currentPage.selection = [n as SceneNode];
    figma.viewport.scrollAndZoomIntoView([n as SceneNode]);
  },

  async snapshot(nodeId: string): Promise<NodeLike> {
    const n = (await figma.getNodeByIdAsync(nodeId)) as SceneNode | null;
    if (!n) throw new Error("Frame not found (was it deleted?).");
    if (n.type === "FRAME") syncHints(n);
    const root = await snapshotNode(n, true, new Map());
    const annotations = await annotationsIn(n);
    if (annotations.length) root.annotations = annotations;
    if (!isBuilt(n) && n.getPluginData(DOC.details)) root.details = readDetails(n).details;
    return root;
  },

  async exportPng(nodeId: string): Promise<Uint8Array> {
    const n = (await figma.getNodeByIdAsync(nodeId)) as SceneNode | null;
    if (!n || !("exportAsync" in n)) throw new Error("node not found");
    return exportWithOutlines(n, { format: "PNG", constraint: { type: "SCALE", value: 2 } });
  },
};

function markNode(n: SceneNode, takenRelPaths: string[]): { docId: string; relPath: string } {
  const docId = uuid();
  const relPath = uniqueRelPath(slugify(n.name) + ".md", takenRelPaths);
  n.setPluginData(PD.docId, docId);
  n.setPluginData(PD.relPath, relPath);
  n.setPluginData(PD.nodeId, n.id);
  return { docId, relPath };
}

function findDocNode(docId: string): SceneNode {
  const n = figma.root.findAllWithCriteria({ types: [...DOC_TYPES], pluginData: { keys: [PD.docId] } }).find(
    (x) => x.getPluginData(PD.docId) === docId,
  );
  if (!n) throw new Error("Doc frame not found.");
  return n;
}

function pageNodeOf(n: BaseNode): PageNode {
  let p: BaseNode | null = n;
  while (p && p.type !== "PAGE") p = p.parent;
  return p as PageNode;
}
const pageOf = (n: BaseNode): string => pageNodeOf(n)?.name ?? "";

// ---------- snapshot: SceneNode -> NodeLike ----------

function hasVisiblePaint(n: SceneNode): boolean {
  const vis = (paints: readonly Paint[] | typeof figma.mixed | undefined): boolean =>
    Array.isArray(paints) && paints.some((p: Paint) => p.visible !== false && (p.opacity ?? 1) > 0);
  if ("fills" in n && vis(n.fills as readonly Paint[])) return true;
  if ("strokes" in n && vis(n.strokes) && (("strokeWeight" in n && n.strokeWeight !== 0) || !("strokeWeight" in n))) return true;
  if ("effects" in n && n.effects.some((e) => e.visible !== false)) return true;
  return false;
}

/** `inSection`: inside a doc-builder section (HANDOFF-04 §6), which is read whole, painted table cells included. */
async function snapshotNode(n: SceneNode, isRoot: boolean, styleNames: Map<string, string>, inSection = false): Promise<NodeLike> {
  const base: NodeLike = {
    id: n.id,
    name: n.name,
    type: n.type,
    visible: n.visible,
    x: n.x,
    y: n.y,
    width: n.width,
    height: n.height,
    hasVisiblePaint: isRoot ? false : hasVisiblePaint(n),
  };
  if ("layoutMode" in n && (n.layoutMode === "HORIZONTAL" || n.layoutMode === "VERTICAL")) base.layoutMode = n.layoutMode;
  const role = roleOf(n);
  const section = sectionOf(n);
  const placeholder = n.getPluginData(DOC.placeholder);
  if (role) base.role = role;
  if (section) base.section = section;
  if (placeholder) base.placeholder = placeholder;
  const deep = inSection || !!section;

  if (n.type === "TEXT") {
    base.segments = await textSegments(n, styleNames);
  } else if ((isRoot || deep || ((n.type === "FRAME" || n.type === "GROUP" || n.type === "SECTION") && !base.hasVisiblePaint)) && "children" in n) {
    // Only transparent containers (and sections) are descended into; everything else becomes one image.
    const kids: NodeLike[] = [];
    for (const c of n.children) {
      if (!c.visible || c.name.startsWith("_")) continue; // skipped by rule 5; no need to read them
      if (isPluginNode(c)) continue; // Companion cards, outlines and arrows: outlines go into the screen's image, cards into the table
      // A Screen slot is exported whole as one image: its content only needs to exist, not be read.
      kids.push(role === "slot" ? { id: c.id, name: c.name, type: c.type, visible: true, x: c.x, y: c.y, width: c.width, height: c.height, hasVisiblePaint: true } : await snapshotNode(c, false, styleNames, deep));
    }
    base.children = kids;
  }
  return base;
}

async function textSegments(n: TextNode, styleNames: Map<string, string>): Promise<TextSegmentLike[]> {
  const segs = n.getStyledTextSegments([
    "fontSize",
    "fontName",
    "fontWeight",
    "listOptions",
    "hyperlink",
    "textStyleId",
  ]);
  const out: TextSegmentLike[] = [];
  for (const s of segs) {
    let styleName: string | undefined;
    if (s.textStyleId) {
      if (!styleNames.has(s.textStyleId)) {
        const st = await figma.getStyleByIdAsync(s.textStyleId);
        styleNames.set(s.textStyleId, st ? st.name : "");
      }
      styleName = styleNames.get(s.textStyleId) || undefined;
    }
    out.push({
      text: s.characters,
      fontSize: s.fontSize,
      fontFamily: s.fontName.family,
      fontStyle: s.fontName.style,
      fontWeight: s.fontWeight,
      list: s.listOptions.type,
      href: s.hyperlink && s.hyperlink.type === "URL" ? s.hyperlink.value : undefined,
      styleName,
    });
  }
  return out;
}
