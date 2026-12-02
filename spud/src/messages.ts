// Message protocol between the plugin main thread (extract) and the UI iframe (network + sync).
// No Figma dependency.

/** Per Figma file, shared with everyone who opens it (figma.root plugin data). Never holds the token. */
export type FileConfig = {
  /** "" = nothing set up yet */
  mode: "" | "github" | "local";
  owner: string;
  repo: string;
  /** "" = the repo's default branch */
  branch: string;
  /** "" = the repository root */
  docsFolder: string;
};

/** "docs" is only the onboarding default; an empty folder saved later means the repository root. */
export const DEFAULT_FILE_CONFIG: FileConfig = { mode: "", owner: "", repo: "", branch: "", docsFolder: "docs" };

/** Per user, this computer only (figma.clientStorage). */
export type UserConfig = {
  /** fine-grained PAT; one per user, shared across files */
  token: string;
  /** ISO date the token expires (from GitHub's response header); "" = unknown. Shared across files like the token. */
  tokenExpires: string;
  /** personal overrides for this file; "" = use the file value. repoOverride is "owner/repo". */
  repoOverride: string;
  branchOverride: string;
  folderOverride: string;
  /** screen 19 was dismissed for this file */
  noticeDismissed: boolean;
};

export const DEFAULT_USER_CONFIG: UserConfig = {
  token: "",
  tokenExpires: "",
  repoOverride: "",
  branchOverride: "",
  folderOverride: "",
  noticeDismissed: false,
};

export type DocInfo = {
  docId: string;
  nodeId: string;
  name: string;
  page: string;
  /** path relative to the docs folder */
  relPath: string;
  /** another frame with the same docId exists and this one looks like the copy */
  duplicate: boolean;
  /** title layer of a New-doc frame, else the frame name */
  title: string;
  details: DocDetails;
};

/** HANDOFF-04 §7: read from the doc frame's tagged layers, or from `docDetails` plugin data (Mark-as-doc docs). */
export type DocDetails = {
  description: string;
  /** Q-D6: several issues, one table row each; no validation */
  issues: string[];
  /** Markdown as typed ("1. …", "- …"); real Figma lists on the canvas (Q-D1) */
  what: string;
  why: string;
};
export const EMPTY_DETAILS: DocDetails = { description: "", issues: [], what: "", why: "" };

/** HANDOFF-04 §5.3 */
export type Layout = "standard" | "blank";
export type NewDoc = DocDetails & { title: string; layout: Layout };

export type SelectionInfo = {
  nodeId: string;
  name: string;
  type: string;
  /** markable as a Doc (single FRAME/SECTION/COMPONENT, not already a Doc, not inside one) */
  markable: boolean;
  docId?: string;
  /** inside a doc frame (so not markable) */
  inDoc?: boolean;
} | null;

/** Companion tab (handoff 03): per user, all files (clientStorage). */
export type CompanionPrefs = {
  autoConnect: boolean;
  /** keys of collapsed cards / lists; default: everything open */
  closed: string[];
};
export const DEFAULT_COMPANION_PREFS: CompanionPrefs = { autoConnect: false, closed: [] };

/** Private to this user, per file (clientStorage, Q-N1). No frame link yet (HANDOFF-03 §7). */
export type QuickNote = { id: string; text: string; /** ISO date */ createdAt: string; /** was added as an annotation (Q-N2: kept, marked) */ annotated?: boolean };

/** Canvas selection, minus the plugin's own arrows and annotations. */
export type SelectionCounts = { objects: number; frames: number };

export type BuiltPayload = {
  docId: string;
  title: string;
  relPath: string;
  path: string;
  nodeId: string;
  markdown: string;
  files: { path: string; bytes: Uint8Array; sha: string }[];
  warnings: string[];
};

export type UIToMain =
  | { type: "init" }
  | { type: "saveFileConfig"; config: FileConfig }
  | { type: "saveUserConfig"; config: UserConfig }
  | { type: "listDocs" }
  | { type: "mark" }
  | { type: "reId"; docId: string }
  | { type: "newDoc"; doc: NewDoc }
  | { type: "saveDetails"; docId: string; title: string; details: DocDetails }
  | { type: "focus"; docId: string }
  /** docsFolder: the effective folder (personal override or file value) */
  | { type: "build"; docsFolder: string }
  | { type: "savePrefs"; prefs: CompanionPrefs }
  | { type: "saveNotes"; notes: QuickNote[] }
  /** connect the selected frames in selection order */
  | { type: "connect" }
  /** one annotation per selected object; color = an ANNOTATION_COLORS name */
  | { type: "annotate"; title: string; text: string; color: string };

export type MainToUI =
  /** fileId: stable per-file id (figma.fileKey is not available to public plugins) */
  | { type: "config"; file: FileConfig; user: UserConfig; fileId: string }
  | { type: "docs"; docs: DocInfo[]; fileKey?: string }
  | { type: "selection"; selection: SelectionInfo; counts: SelectionCounts }
  | { type: "companion"; prefs: CompanionPrefs; notes: QuickNote[] }
  /** result of a canvas action, for the aria-live region */
  | { type: "announce"; text: string; /** show it as a note too (Q-F2 "already connected") */ note?: boolean }
  | { type: "built"; docs: BuiltPayload[]; fileKey?: string }
  | { type: "progress"; text: string }
  /** `build`: the failed request was a conversion, so the UI should stop waiting for "built". */
  | { type: "error"; message: string; build?: boolean };
