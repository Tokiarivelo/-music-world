import { Box3 } from "three";
import { describe, expect, it } from "vitest";
import { cityOf } from "@/engine/city";
import { NEON_NOCTURNE } from "@/templates/default";
import type { Template } from "@/templates/generated";
import { TransitView } from "../views/transit-view";
import { kindRecipe, buildShapeGeometry, kindRecipeName, triangleCount } from "./builtin-shapes";
import { buildRecipeGeometry, type ShapeRecipe } from "./recipe-builder";
import { STOCK_RECIPES } from "./stock-recipes";
import { buildCabinGeometry, buildTrainGeometry } from "./transit-geometry";
import { cabinFromRecipe, tieFromRecipe, trainFromRecipe } from "./transit-recipes";
import { MAX_TIES_PER_LINE, tieMatrices } from "./transit-geometry";
import { metroLines } from "@/engine/transit";

const box = (g: { getAttribute(n: string): unknown }) => new Box3().setFromBufferAttribute(g.getAttribute("position") as never);
const stock = (name: string) => STOCK_RECIPES.find((r) => r.name === name)! as ShapeRecipe;

describe("train and cabin recipes", () => {
  it("give nothing when the template has no such recipe", () => {
    expect(trainFromRecipe([])).toBeNull();
    expect(cabinFromRecipe([stock("train")])).toBeNull();
  });

  it("take the size and the place of the built-in shapes", () => {
    for (const [fromRecipe, builtIn] of [
      [trainFromRecipe([stock("train")])!, buildTrainGeometry()],
      [cabinFromRecipe([stock("cabin")])!, buildCabinGeometry()],
    ] as const) {
      const a = box(fromRecipe);
      const b = box(builtIn);
      for (const key of ["min", "max"] as const) for (const axis of ["x", "y", "z"] as const) expect(a[key][axis]).toBeCloseTo(b[key][axis], 4);
    }
  });

  it("an edited recipe changes what the transit view draws", () => {
    const template = NEON_NOCTURNE as Template;
    const city = cityOf(template, 1);
    const trains = (recipes: ShapeRecipe[]) => {
      const view = new TransitView(city, { metro: true, recipes, palette: template.palette });
      const mesh = view.object.getObjectByName("transit:trains") as { geometry: Parameters<typeof triangleCount>[0] } | undefined;
      const count = mesh ? triangleCount(mesh.geometry) : 0;
      view.dispose();
      return count;
    };
    const base = trainFromRecipe([stock("train")])!;
    const edited = { ...structuredClone(stock("train")), nodes: stock("train").nodes.slice(0, 4) } as ShapeRecipe;
    expect(trains([stock("train")])).toBe(triangleCount(base));
    expect(trains([edited])).toBeLessThan(trains([stock("train")]));
  });
});

describe("a kind_<kind> recipe replaces the built-in shape", () => {
  it.each(["spike", "crystal", "cluster", "cloud", "bush", "bicycle", "airplane", "terrain_ridge", "tree", "conifer", "car"] as const)("%s", (kind) => {
    const recipe = { ...structuredClone(stock(kind)), name: kindRecipeName(kind), nodes: stock(kind).nodes.slice(0, 2) } as ShapeRecipe;
    expect(kindRecipe([recipe], kind)).toBe(recipe);
    const edited = buildShapeGeometry(kind, [recipe]);
    const plain = buildShapeGeometry(kind, []);
    const own = buildRecipeGeometry(recipe)!;
    expect(Array.from(edited.getAttribute("position").array)).toEqual(Array.from(own.getAttribute("position").array));
    expect(Array.from(plain.getAttribute("position").array)).not.toEqual(Array.from(own.getAttribute("position").array));
  });

  it("never replaces the city buildings or a recipe kind", () => {
    const recipe = { ...stock("house"), name: kindRecipeName("building") } as ShapeRecipe;
    expect(kindRecipe([recipe], "building")).toBeUndefined();
    expect(kindRecipe([recipe], "recipe:house")).toBeUndefined();
  });
});

describe("rail_tie recipe (13-authored-models 8.5)", () => {
  const tie = { ...structuredClone(stock("house")), name: "rail_tie" } as ShapeRecipe;
  const template = NEON_NOCTURNE as Template;
  const city = cityOf(template, 1);
  const view = (recipes: ShapeRecipe[]) => new TransitView(city, { metro: true, recipes, palette: template.palette });

  it("is normalised to a unit footprint on the ground", () => {
    const b = box(tieFromRecipe([tie])!);
    expect(b.min.y).toBeCloseTo(0, 5);
    expect(b.max.x - b.min.x).toBeCloseTo(1, 4);
    expect(b.max.y - b.min.y).toBeCloseTo(1, 4);
    expect(tieFromRecipe([])).toBeNull();
  });

  it("is placed along every line as one instanced mesh, one draw call, in place of the box sleepers", () => {
    const plain = view([]);
    const edited = view([tie]);
    const ties = edited.object.getObjectByName("transit:ties") as { count: number } | undefined;
    expect(plain.object.getObjectByName("transit:ties")).toBeUndefined();
    expect(ties!.count).toBe(metroLines(city).reduce((n, line) => n + tieMatrices(line, city.rail, city.transitScale).length, 0));
    expect(edited.object.children.length).toBe(plain.object.children.length + 1);
    const fixed = (v: typeof plain) => triangleCount((v.object.getObjectByName("transit:fixed") as unknown as { geometry: Parameters<typeof triangleCount>[0] }).geometry);
    expect(fixed(edited)).toBeLessThan(fixed(plain));
    plain.dispose();
    edited.dispose();
  });

  it("never places more than the cap per line, and follows the track spacing", () => {
    for (const line of metroLines(city)) {
      expect(tieMatrices(line, { gauge: 0.03, tieSpacing: 0.001 }, 1).length).toBeLessThanOrEqual(MAX_TIES_PER_LINE + 1);
      expect(tieMatrices(line, { gauge: 0.03, tieSpacing: 0.2 }, 1).length).toBeLessThan(tieMatrices(line, { gauge: 0.03, tieSpacing: 0.045 }, 1).length);
    }
  });
});
