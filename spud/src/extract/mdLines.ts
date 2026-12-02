// Markdown lists as typed in the panel <-> lines with a Figma list type (Q-D1: real Figma lists). Pure.
import type { Block, Span } from "../types";

export type ListType = "NONE" | "ORDERED" | "UNORDERED";
export type Line = { text: string; list: ListType };

const ORDERED = /^\s*\d+[.)]\s+/;
const BULLET = /^\s*[-*+]\s+/;

/** "1. a\n- b\nc" -> lines without their markers, each with its list type. */
export function parseMdLines(md: string): Line[] {
  return md.replace(/\r\n?/g, "\n").split("\n").map((l) => {
    if (ORDERED.test(l)) return { text: l.replace(ORDERED, ""), list: "ORDERED" };
    if (BULLET.test(l)) return { text: l.replace(BULLET, ""), list: "UNORDERED" };
    return { text: l, list: "NONE" };
  });
}

/** Inverse of parseMdLines; ordered lines count up within a run. */
export function toMd(lines: Line[]): string {
  let n = 0;
  return lines
    .map((l) => {
      n = l.list === "ORDERED" ? n + 1 : 0;
      return l.list === "ORDERED" ? `${n}. ${l.text}` : l.list === "UNORDERED" ? `- ${l.text}` : l.text;
    })
    .join("\n");
}

/** Detail text (Mark-as-doc docs, §7) -> blocks: list runs become lists, other lines paragraphs. */
export function mdToBlocks(md: string): Block[] {
  const out: Block[] = [];
  let open: Extract<Block, { type: "list" }> | null = null;
  for (const l of parseMdLines(md)) {
    if (!l.text.trim()) {
      open = null;
      continue;
    }
    const spans: Span[] = [{ text: l.text.trim() }];
    if (l.list === "NONE") {
      open = null;
      out.push({ type: "paragraph", spans });
    } else if (open && open.ordered === (l.list === "ORDERED")) open.items.push(spans);
    else out.push((open = { type: "list", ordered: l.list === "ORDERED", items: [spans] }));
  }
  return out;
}
