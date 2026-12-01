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
import { cabinFromRecipe, trainFromRecipe } from "./transit-recipes";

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
