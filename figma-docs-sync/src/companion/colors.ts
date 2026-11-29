// Canvas colours (design/handover-03 HANDOFF §4.3). Not plugin-theme tokens: the one allowed raw-hex list.
export type AnnotationColor = { name: string; hex: string; /** text on the colour */ on: string };

const NAVY = "#0D1321";
export const ANNOTATION_COLORS: readonly AnnotationColor[] = [
  { name: "Yellow", hex: "#FFCD29", on: NAVY },
  { name: "Magenta", hex: "#E23CA4", on: NAVY },
  { name: "Cyan", hex: "#1BC4E0", on: NAVY },
  { name: "Green", hex: "#14AE5C", on: NAVY },
  { name: "Purple", hex: "#9747FF", on: "#FFFFFF" },
  { name: "Orange", hex: "#FF7A1A", on: NAVY },
];
export const colorByName = (name: string): AnnotationColor => ANNOTATION_COLORS.find((c) => c.name === name) ?? ANNOTATION_COLORS[0];

/** Flow arrows: one default style for now (§4.1). Annotation card body: text on white. */
export const FLOW_COLOR = "#757575";
export const CARD_BODY = { fill: "#FFFFFF", text: NAVY } as const;
