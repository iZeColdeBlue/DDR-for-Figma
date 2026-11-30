import { describe, expect, it } from "vitest";
import { pad2, route, placeCard, follow, CARD_GAP_Y } from "../src/companion/geometry";
import { ANNOTATION_COLORS, colorByName } from "../src/companion/colors";
import { noteTime } from "../src/ui/logic";

const R = (x: number, y: number, width = 100, height = 100) => ({ x, y, width, height });

describe("Flow route (closest sides)", () => {
  it("B to the right, same row: right side of A to left side of B, straight", () => {
    expect(route(R(0, 0), R(300, 0))).toEqual([{ x: 100, y: 50 }, { x: 300, y: 50 }]);
  });
  it("B to the left: left side of A to right side of B", () => {
    expect(route(R(300, 0), R(0, 0))).toEqual([{ x: 300, y: 50 }, { x: 100, y: 50 }]);
  });
  it("B right and lower: elbow through the middle of the gap", () => {
    expect(route(R(0, 0), R(300, 50))).toEqual([{ x: 100, y: 50 }, { x: 200, y: 50 }, { x: 200, y: 100 }, { x: 300, y: 100 }]);
  });
  it("B below with the larger vertical gap: bottom of A to top of B", () => {
    expect(route(R(0, 0), R(20, 400))).toEqual([{ x: 50, y: 100 }, { x: 50, y: 250 }, { x: 70, y: 250 }, { x: 70, y: 400 }]);
  });
  it("B above: top of A to bottom of B", () => {
    expect(route(R(0, 400), R(0, 0))).toEqual([{ x: 50, y: 400 }, { x: 50, y: 100 }]);
  });
  it("overlapping frames: centre to centre", () => {
    expect(route(R(0, 0), R(50, 50))).toEqual([{ x: 50, y: 50 }, { x: 100, y: 100 }]);
  });
});

describe("annotation cards stack beside the top-level frame", () => {
  it("a new card starts level with its object", () => {
    expect(placeCard(300, 50, [])).toBe(300);
    expect(placeCard(300, 50, [{ y: 0, height: 80 }])).toBe(300); // far enough below
  });
  it("is pushed below every card it would overlap, in order", () => {
    const column = [
      { y: 280, height: 60 },
      { y: 100, height: 80 },
      { y: 360, height: 40 },
    ];
    expect(placeCard(120, 50, column)).toBe(100 + 80 + CARD_GAP_Y); // fits in the gap before 280
    expect(placeCard(120, 100, column)).toBe(360 + 40 + CARD_GAP_Y); // too tall for the gaps
  });
  it("numbers are two digits", () => {
    expect([pad2(1), pad2(12)]).toEqual(["01", "12"]);
  });
});

describe("annotation card follows its object", () => {
  const o = { x: 0, y: 0 };
  it("moves with the object", () => expect(follow(o, { x: 10, y: 5 }, o, o)).toEqual({ x: 10, y: 5 }));
  it("stays when the object did not move", () => expect(follow(o, o, o, { x: 30, y: 0 })).toBeNull());
  it("is not moved twice when it shares a moved parent (section)", () =>
    expect(follow(o, { x: 10, y: 5 }, o, { x: 10, y: 5 })).toBeNull());
});

describe("annotation colours", () => {
  it("six named colours, Yellow first (default), unknown names fall back to Yellow", () => {
    expect(ANNOTATION_COLORS.map((c) => c.name)).toEqual(["Yellow", "Magenta", "Cyan", "Green", "Purple", "Orange"]);
    expect(colorByName("Nope").name).toBe("Yellow");
    expect(colorByName("Purple").on).toBe("#FFFFFF");
  });
});

describe("note time", () => {
  it("formats like the note card: 29.11.2026 - 10:37", () => {
    expect(noteTime(new Date(2026, 10, 29, 10, 37).toISOString())).toBe("29.11.2026 - 10:37");
  });
});
