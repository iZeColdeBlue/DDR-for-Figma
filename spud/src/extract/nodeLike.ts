// Thin, JSON-serialisable node interface (blueprint §8). The Figma adapter
// (figmaHost.ts) snapshots real SceneNodes into this shape; tests build it by hand.

import type { Annotation } from "../types";
import type { DocDetails } from "../messages";

export interface TextSegmentLike {
  text: string;
  fontSize: number;
  fontFamily: string;
  /** e.g. "Bold", "Italic", "Regular" (Figma font style name) */
  fontStyle: string;
  fontWeight: number;
  list: "NONE" | "ORDERED" | "UNORDERED";
  href?: string;
  /** Name of the applied text style, if any (e.g. "Heading/H2"). */
  styleName?: string;
}

export interface NodeLike {
  id: string;
  name: string;
  /** Figma node type string: FRAME, GROUP, SECTION, TEXT, INSTANCE, RECTANGLE, … */
  type: string;
  visible: boolean;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Auto-layout direction; absent/"NONE" means free-form. */
  layoutMode?: "NONE" | "HORIZONTAL" | "VERTICAL";
  /** True if the node has any visible fill, stroke or effect. */
  hasVisiblePaint: boolean;
  children?: NodeLike[];
  segments?: TextSegmentLike[];
  /** Root only: Companion annotations whose object lies inside this node, in number order. */
  annotations?: Annotation[];
  /** Doc builder tags (HANDOFF-04 §6.3): section type, layer role, original placeholder text. */
  section?: "table" | "screen" | "text";
  role?: string;
  placeholder?: string;
  /** Root only: details of a Mark-as-doc doc (`docDetails` plugin data, §7). */
  details?: DocDetails;
}
