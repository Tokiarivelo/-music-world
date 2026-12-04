import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { OBJECT_DRAG_TYPE, PLACED_LIMIT_M, objectDropOf, parseObjectPayload } from "./object-drop";

describe("object drop", () => {
  it("uses the agreed drag type", () => {
    expect(OBJECT_DRAG_TYPE).toBe("application/x-mw-object");
  });

  it("reads the kind of a valid payload and ignores the rest", () => {
    expect(parseObjectPayload('{"kind":"tree"}')).toBe("tree");
    expect(parseObjectPayload('{"kind":"tree","extra":1}')).toBe("tree");
    for (const bad of ["", "tree", "null", "[]", "{}", '{"kind":3}', '{"kind":""}', '{"kind":', "42"]) expect(parseObjectPayload(bad)).toBeNull();
  });

  it("keeps the point inside the limits and never returns NaN", () => {
    expect(objectDropOf('{"kind":"tree"}', { x: 3.5, z: -2 })).toEqual({ kind: "tree", x: 3.5, z: -2 });
    expect(objectDropOf('{"kind":"tree"}', { x: 500, z: -500 })).toEqual({ kind: "tree", x: PLACED_LIMIT_M, z: -PLACED_LIMIT_M });
    expect(objectDropOf("nope", { x: 0, z: 0 })).toBeNull();
    fc.assert(
      fc.property(fc.double(), fc.double(), (x, z) => {
        const drop = objectDropOf('{"kind":"k"}', { x, z })!;
        expect(Math.abs(drop.x)).toBeLessThanOrEqual(PLACED_LIMIT_M);
        expect(Math.abs(drop.z)).toBeLessThanOrEqual(PLACED_LIMIT_M);
      }),
    );
  });
});
