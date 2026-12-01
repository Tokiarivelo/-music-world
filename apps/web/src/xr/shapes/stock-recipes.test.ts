import { describe, expect, it } from "vitest";
import { TemplateSchema } from "@/templates/generated";
import { NEON_NOCTURNE } from "@/templates/default";
import { buildShapeGeometry, triangleCount } from "./builtin-shapes";
import { buildRecipeGeometry } from "./recipe-builder";
import { STOCK_RECIPES } from "./stock-recipes";
import { SHAPE_TRIANGLE_BUDGET } from "../constants";

describe("stock recipes", () => {
  it.each(STOCK_RECIPES.map((r) => [r.name, r] as const))(
    "%s builds within the budget on the unit footprint",
    (_, recipe) => {
      const g = buildRecipeGeometry(recipe)!;
      expect(g).not.toBeNull();
      expect(triangleCount(g)).toBeLessThanOrEqual(SHAPE_TRIANGLE_BUDGET);
      g.computeBoundingBox();
      const { min, max } = g.boundingBox!;
      expect(min.y).toBeCloseTo(0, 6);
      expect(max.y).toBeCloseTo(1, 6);
      for (const v of [min.x, min.z, max.x, max.z])
        expect(Math.abs(v)).toBeLessThanOrEqual(0.5 + 1e-6);
    },
  );

  it("every id is unique per recipe and the whole set is a valid template", () => {
    for (const r of STOCK_RECIPES)
      expect(new Set(r.nodes.map((n) => n.id)).size).toBe(r.nodes.length);
    const parsed = TemplateSchema.safeParse({
      ...NEON_NOCTURNE,
      recipes: [...STOCK_RECIPES],
    });
    expect(parsed.success).toBe(true);
  });

  // 5.5: the editable copy of a builtin kind keeps the look of the procedural shape (same width and depth proportions).
  it.each(["spike", "crystal", "cluster", "cloud", "bush", "bicycle", "airplane", "terrain_ridge", "tree", "conifer", "car"] as const)(
    "%s: the recipe has the proportions of the procedural shape",
    (kind) => {
      const size = (g: ReturnType<typeof buildShapeGeometry>) => {
        g.computeBoundingBox();
        const b = g.boundingBox!;
        return { w: b.max.x - b.min.x, d: b.max.z - b.min.z };
      };
      const stock = size(buildRecipeGeometry(STOCK_RECIPES.find((r) => r.name === kind)!)!);
      const proc = size(buildShapeGeometry(kind));
      expect(stock.w / proc.w).toBeGreaterThan(0.55);
      expect(stock.w / proc.w).toBeLessThan(1.8);
      expect(stock.d / proc.d).toBeGreaterThan(0.4);
      expect(stock.d / proc.d).toBeLessThan(2.5);
    },
  );
});
