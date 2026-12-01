"""ShapeRecipe contract (`music-world.shape.v1`): a 3D shape in a closed language, built by deterministic code.

A model never produces vertices (PROJECT.md §6). It produces a recipe: a few parts from a closed list of operations
with bounded numbers. The web builder (`xr/shapes/recipe-builder.ts`) turns it into one geometry that is rendered with
one InstancedMesh per kind. `ShapeRecipe.triangle_count` is the Python mirror of that builder's size: the budget is
checked before anything is built, and a parity test compares it with the real geometry.

Coordinates are normalized: the footprint is the unit square on x/z (centred on 0), the base is at y = 0 and the
instance scales the shape by (footprint, height, footprint) like the builtin kinds. Every field is optional; a field an
operation does not use is ignored.
"""

import base64
import binascii
from collections.abc import Sequence
from typing import Annotated, Literal

from pydantic import Field, StringConstraints, model_validator

from music_world.schemas.base import ContractModel

SCHEMA_ID = "music-world.shape.v1"

RecipeName = Annotated[str, StringConstraints(pattern=r"^[a-z0-9_]{1,40}$")]
Op = Literal["box", "prism", "spike", "stack", "cluster"]
Primitive = Literal["box", "prism", "spike"]
NodePrimitive = Literal["box", "cylinder", "cone", "sphere", "prism", "gable", "extrude", "lathe", "loft", "mesh"]
NodeOperation = Literal["add", "union", "subtract"]
NodeId = Annotated[str, StringConstraints(pattern=r"^[a-z0-9_]{1,24}$")]
NodeName = Annotated[str, StringConstraints(min_length=1, max_length=40)]
PartColorRole = Literal["primary", "accent", "secondary", "staff", "line"]
PartHex = Annotated[str, StringConstraints(pattern=r"^#[0-9a-fA-F]{6}$")]
PartTexture = Literal["none", "brick", "wood", "stone", "tile", "glass"]
MAX_NODES = 48
MAX_PROFILE_POINTS = 12
MIN_RINGS = 2
MAX_RINGS = 8
BEVELLED_BOX_TRIANGLES = 44  # 6 faces x 2 + 12 edge strips x 2 + 8 corners
BOOLEAN_EXTRA_TRIANGLES = 48  # estimate added per union / subtract node: the real count is checked after the build
MAX_NODE_DEPTH = 4
MAX_MESH_VERTICES = 1200
MAX_MESH_TRIANGLES = 1000
MAX_FACE_GROUPS = 16
MESH_QUANTUM = 32767  # a mesh position is an int16 `q`: the coordinate is q / MESH_QUANTUM (unit space, range -1 to 1)
SPHERE_SEGMENTS = 8  # mirrored by SPHERE_SEGMENTS / SPHERE_RINGS in xr/shapes/node-builder.ts
SPHERE_RINGS = 6
LOFT_TRIANGLES = 12  # two rectangular sections joined by four quads, like a box
GABLE_TRIANGLES = 8  # two end triangles, two sloped rectangles, one bottom rectangle

DEFAULT_FOOTPRINT_M = 0.25  # mirrored by RECIPE_FOOTPRINT (apps/web/src/xr/constants.ts)
MAX_TRIANGLES_CAP = 2000  # PROJECT.md §6 example; builtin kinds stay under SHAPE_TRIANGLE_BUDGET (xr/constants.ts)
DEFAULT_MAX_TRIANGLES = 500
SPIKE_SIDES = 4  # a spike is an open 4-sided cone


def primitive_triangles(of: Primitive, sides: int, taper: float) -> int:
    """Triangles of one primitive. box: 12; prism: n sides as 2n triangles + a bottom cap + a top cap (none when the
    prism ends in a point, taper = 0); spike: 4 (open cone)."""
    if of == "box":
        return 12
    if of == "spike":
        return SPIKE_SIDES
    return 4 * sides if taper > 0 else 2 * sides


class Part(ContractModel):
    op: Op
    of: Primitive = Field(default="box", description="stack and cluster: the primitive that is repeated.")
    width: float = Field(default=0.5, ge=0.05, le=1, description="Footprint along x (diameter for prism and spike).")
    depth: float = Field(default=0.5, ge=0.05, le=1, description="Footprint along z (box only).")
    height: float = Field(default=0.5, ge=0.05, le=1)
    y: float = Field(default=0, ge=0, le=1, description="Height of the part's base above the shape's base.")
    sides: int = Field(default=6, ge=3, le=12, description="prism, and a repeated prism: number of sides.")
    taper: float = Field(default=1, ge=0, le=1, description="prism: top radius / bottom radius; 0 ends in a point.")
    levels: int = Field(default=3, ge=2, le=8, description="stack: number of floors.")
    shrink: float = Field(default=0.8, ge=0.5, le=1, description="stack: width of a floor / width of the one below.")
    count: int = Field(default=4, ge=2, le=12, description="cluster: number of copies.")
    spread: float = Field(default=0.6, ge=0, le=1, description="cluster: radius of the ring of copies (unit square).")
    seed_offset: int = Field(default=0, ge=0, le=99, description="cluster: varies the heights and angles.")

    def triangle_count(self) -> int:
        if self.op in ("box", "prism", "spike"):
            return primitive_triangles(self.op, self.sides, self.taper)
        # stack floors are straight (taper 1); cluster copies keep the part's taper.
        per = primitive_triangles(self.of, self.sides, 1.0 if self.op == "stack" else self.taper)
        return (self.levels if self.op == "stack" else self.count) * per


class Vec3(ContractModel):
    x: float = Field(default=0, ge=-2, le=2)
    y: float = Field(default=0, ge=-2, le=2)
    z: float = Field(default=0, ge=-2, le=2)


class Point2(ContractModel):
    """A point of an extrusion outline on the ground plane, inside the unit footprint."""

    x: float = Field(default=0, ge=-0.5, le=0.5)
    z: float = Field(default=0, ge=-0.5, le=0.5)


class Ring(ContractModel):
    """One ring of a lathe profile: radius `r` (unit footprint, 0.5 is the full half-width) at height `y` (0 to 1)."""

    r: float = Field(default=0.5, ge=0, le=0.5)
    y: float = Field(default=0, ge=0, le=1)


class LoftTop(ContractModel):
    """Top section of a loft: its width and depth as a share of the base, and how far its centre is moved."""

    x: float = Field(default=1, ge=0.05, le=2)
    z: float = Field(default=1, ge=0.05, le=2)
    dx: float = Field(default=0, ge=-0.5, le=0.5)
    dz: float = Field(default=0, ge=-0.5, le=0.5)


class Rotation(ContractModel):
    """Euler angles in degrees, applied in the order y, x, z."""

    x: float = Field(default=0, ge=-180, le=180)
    y: float = Field(default=0, ge=-180, le=180)
    z: float = Field(default=0, ge=-180, le=180)


class Size(ContractModel):
    x: float = Field(default=0.5, ge=0.02, le=2, description="Width.")
    y: float = Field(default=0.5, ge=0.02, le=2, description="Height.")
    z: float = Field(default=0.5, ge=0.02, le=2, description="Depth.")


def lathe_triangles(radii: Sequence[float], sides: int) -> int:
    """A lathe of `sides` segments: a quad strip (2 triangles per segment) between two rings, one triangle per segment
    where a ring is a point (radius 0), and a fan cap on an end ring that has a radius."""
    pole = 1e-9
    total = 0
    for a, b in zip(radii, radii[1:]):
        total += sides * (2 if a > pole and b > pole else 1 if a > pole or b > pole else 0)
    if radii and radii[0] > pole:
        total += sides
    if radii and radii[-1] > pole:
        total += sides
    return total


def node_primitive_triangles(
    primitive: NodePrimitive,
    sides: int,
    taper: float,
    bevel: float = 0,
    profile_points: int = 0,
    ring_radii: Sequence[float] = (),
    mesh_triangles: int = 0,
) -> int:
    """Triangles of one node. box 12; cylinder 4n; cone 2n; sphere 80; prism 4n (2n when it ends in a point, taper = 0);
    gable 8."""
    if primitive == "box":
        return BEVELLED_BOX_TRIANGLES if bevel > 0 else 12
    if primitive == "mesh":
        return mesh_triangles
    if primitive == "lathe":
        return lathe_triangles(ring_radii, sides)
    if primitive == "loft":
        return LOFT_TRIANGLES
    if primitive == "extrude":
        return 4 * profile_points - 4  # two fan caps of n - 2 triangles, n side quads
    if primitive == "cylinder":
        return 4 * sides
    if primitive == "cone":
        return 2 * sides
    if primitive == "sphere":
        return SPHERE_SEGMENTS * (2 * SPHERE_RINGS - 2)
    if primitive == "gable":
        return GABLE_TRIANGLES
    return 4 * sides if taper > 0 else 2 * sides


def _decode(name: str, text: str) -> bytes:
    try:
        return base64.b64decode(text, validate=True)
    except (binascii.Error, ValueError) as error:
        raise ValueError(f"mesh.{name} is not valid base64") from error


class MeshData(ContractModel):
    """Explicit triangles of a `mesh` node, in the same unit space as the other primitives (footprint x/z in -0.5 to 0.5,
    height 0 to 1): positions are little-endian int16 triples (`q / 32767`), indices little-endian uint16 triples, groups one
    byte per triangle (the face group it belongs to, for colours). Bounded so a model cannot ship a heavy mesh."""

    positions: str = Field(max_length=MAX_MESH_VERTICES * 8 + 8, description="base64 of int16 x, y, z per vertex.")
    indices: str = Field(max_length=MAX_MESH_TRIANGLES * 8 + 8, description="base64 of uint16 a, b, c per triangle.")
    groups: str | None = Field(
        default=None, max_length=MAX_MESH_TRIANGLES * 4 // 3 + 8, description="base64 of one uint8 group per triangle."
    )
    group_names: list[NodeName] = Field(default=[], max_length=MAX_FACE_GROUPS)
    group_colors: list[PartColorRole | PartHex | None] = Field(
        default=[],
        max_length=MAX_FACE_GROUPS,
        description="Tint of each group, in the order of `group_names`: a palette role or a hex; null keeps the object's colour.",
    )

    @model_validator(mode="after")
    def _consistent(self) -> "MeshData":
        if len(self.group_colors) > len(self.group_names):
            raise ValueError("mesh.groupColors names more groups than groupNames")
        positions = _decode("positions", self.positions)
        indices = _decode("indices", self.indices)
        if len(positions) == 0 or len(positions) % 6 != 0:
            raise ValueError("mesh.positions must hold whole int16 triples")
        vertices = len(positions) // 6
        if vertices > MAX_MESH_VERTICES:
            raise ValueError(f"mesh has more than {MAX_MESH_VERTICES} vertices")
        if len(indices) == 0 or len(indices) % 6 != 0:
            raise ValueError("mesh.indices must hold whole uint16 triples")
        triangles = len(indices) // 6
        if triangles > MAX_MESH_TRIANGLES:
            raise ValueError(f"mesh has more than {MAX_MESH_TRIANGLES} triangles")
        if any(int.from_bytes(indices[i : i + 2], "little") >= vertices for i in range(0, len(indices), 2)):
            raise ValueError("mesh.indices points outside the vertices")
        if self.groups is not None:
            groups = _decode("groups", self.groups)
            if len(groups) != triangles:
                raise ValueError("mesh.groups needs one byte per triangle")
            if any(g >= max(1, len(self.group_names)) for g in groups):
                raise ValueError("mesh.groups names a group that does not exist")
        return self

    @property
    def triangles(self) -> int:
        return len(_decode("indices", self.indices)) // 6


class PartMaterial(ContractModel):
    """Look of one part. A colour tints the object's own colour (white keeps it); it never replaces it."""

    color: PartHex | None = Field(default=None, description="Hex tint of the part. Wins over `color_role`.")
    color_role: PartColorRole | None = Field(default=None, description="Tint taken from the template palette.")
    emissive: float = Field(default=0, ge=0, le=1, description="Glow: 0 none, 1 about 60 % brighter.")
    roughness: float | None = Field(default=None, ge=0, le=1, description="0 mirror-like, 1 matte (lit material only).")
    texture: PartTexture = Field(default="none", description="Procedural pattern drawn by the shader (no image file).")


def _is_convex(points: list[Point2]) -> bool:
    """True when the outline turns the same way at every corner (collinear points allowed) and has an area."""
    n = len(points)
    sign = 0
    area2 = 0.0
    for i in range(n):
        a, b, c = points[i], points[(i + 1) % n], points[(i + 2) % n]
        cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x)
        area2 += a.x * b.z - b.x * a.z
        if abs(cross) < 1e-9:
            continue
        step = 1 if cross > 0 else -1
        if sign and step != sign:
            return False
        sign = step
    return abs(area2) > 1e-6


class PartNode(ContractModel):
    """A named part of an object, edited like a Blender outliner entry.

    Nodes are a flat list; `parent` names an earlier node. A child's position and rotation are in its parent's local
    space (the parent's size is not inherited). `position` is the centre of the node's base: y = 0 stands it on the
    object's base (or on its parent's origin).
    """

    id: NodeId
    name: NodeName
    primitive: NodePrimitive = "box"
    parent: NodeId | None = None
    hidden: bool = False
    position: Vec3 = Vec3()
    rotation: Rotation = Rotation()
    size: Size = Size()
    sides: int = Field(default=8, ge=3, le=12, description="cylinder, cone, prism: number of sides.")
    taper: float = Field(default=1, ge=0, le=1, description="prism: top radius / bottom radius; 0 ends in a point.")
    material: PartMaterial = PartMaterial()
    bevel: float = Field(default=0, ge=0, le=0.45, description="box: chamfer of the edges as a share of each side.")
    profile: list[Point2] = Field(
        default=[], max_length=MAX_PROFILE_POINTS, description="extrude: convex outline, 3 to 12 points, any winding."
    )
    rings: list[Ring] = Field(
        default=[],
        max_length=MAX_RINGS,
        description="lathe: profile revolved round the vertical axis, 2 to 8 rings from bottom to top (`sides` segments).",
    )
    loft: LoftTop = Field(default=LoftTop(), description="loft: top section (base is the node's width and depth).")
    mesh: MeshData | None = Field(default=None, description="mesh: explicit triangles (quantised, bounded).")
    operation: NodeOperation = Field(
        default="add",
        description="add: its own solid. union / subtract: merged into, or cut out of, the solid of its parent.",
    )

    @model_validator(mode="after")
    def _shape_fields(self) -> "PartNode":
        if self.primitive == "extrude":
            if not 3 <= len(self.profile) <= MAX_PROFILE_POINTS:
                raise ValueError("extrude needs a profile of 3 to 12 points")
            if not _is_convex(self.profile):
                raise ValueError("extrude profile must be convex and not flat")
        if self.primitive == "lathe":
            if not MIN_RINGS <= len(self.rings) <= MAX_RINGS:
                raise ValueError("lathe needs 2 to 8 rings")
            if any(b.y <= a.y for a, b in zip(self.rings, self.rings[1:])):
                raise ValueError("lathe rings must go up (strictly increasing y)")
            if all(r.r <= 1e-9 for r in self.rings):
                raise ValueError("lathe needs at least one ring with a radius")
        if (self.primitive == "mesh") != (self.mesh is not None):
            raise ValueError("a mesh node needs `mesh` data, and only a mesh node has it")
        if self.operation != "add" and self.parent is None:
            raise ValueError("union and subtract need a parent part")
        return self

    def triangle_count(self) -> int:
        if self.hidden:
            return 0
        own = node_primitive_triangles(
            self.primitive,
            self.sides,
            self.taper,
            self.bevel,
            len(self.profile),
            [r.r for r in self.rings],
            self.mesh.triangles if self.mesh else 0,
        )
        return own + (BOOLEAN_EXTRA_TRIANGLES if self.operation != "add" else 0)


class ShapeBudget(ContractModel):
    max_triangles: int = Field(
        default=DEFAULT_MAX_TRIANGLES,
        ge=12,
        le=MAX_TRIANGLES_CAP,
        description="Upper bound of the built geometry; the recipe is rejected when its parts need more.",
    )


MAX_MODEL_MORPHS = 8
ModelMorphName = Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9_.-]{1,48}$")]
MorphWeights = dict[ModelMorphName, Annotated[float, Field(ge=-1, le=2)]]


class RecipeVariant(ContractModel):
    """One look of a recipe (a house type): a height factor and a colour jitter range."""

    name: NodeName
    height: float = Field(default=1, ge=0.5, le=1.5, description="Multiplies the instance height.")
    jitter: float = Field(
        default=0, ge=0, le=0.5, description="Colour jitter: lightness varies by up to +/- this share."
    )
    morphs: MorphWeights = Field(
        default={},
        max_length=MAX_MODEL_MORPHS,
        description="Shape key weights laid over the recipe's `model.morphs` for this look: instances wear the looks in turn.",
    )


MAX_VARIANTS = 9
MAX_MODEL_OVERRIDES = 32
ModelFile = Annotated[str, StringConstraints(pattern=r"^[a-z0-9_]{1,48}$")]
ModelPartName = Annotated[str, StringConstraints(min_length=1, max_length=64)]


class ModelOverride(ContractModel):
    """Edit of one named part of an authored model (data only: the GLB file is never rewritten)."""

    hidden: bool = False
    position: Vec3 = Field(default=Vec3(), description="Offset in the model's normalised units (longest side = 1).")
    rotation: Rotation = Rotation()
    scale: float = Field(default=1, ge=0.1, le=4, description="Uniform scale around the part's own centre.")
    color_role: PartColorRole | None = Field(default=None, description="Palette colour; wins over the material's.")
    color: PartHex | None = Field(default=None, description="Hex colour of the part. Wins over `color_role`.")


class ModelBlock(ContractModel):
    """An authored GLB of `/models` used by a recipe, with edits stored as data (spec 13-authored-models)."""

    file: ModelFile = Field(description="Name of a GLB in `/models`, without extension.")
    forward: Literal["x", "z"] = Field(default="x", description="Axis the model's length runs along.")
    flip: bool = False
    scale: float = Field(default=1, ge=0.1, le=4)
    rotation: Rotation = Rotation()
    tint: PartHex | None = Field(default=None, description="Multiplies the natural colours.")
    overrides: dict[ModelPartName, ModelOverride] = Field(
        default={}, max_length=MAX_MODEL_OVERRIDES, description="Edits keyed by the name of a mesh of the GLB."
    )
    morphs: MorphWeights = Field(
        default={},
        max_length=MAX_MODEL_MORPHS,
        description="Weight of each shape key of the GLB, by name (0 = unchanged, 1 = full shape key). Unknown names are ignored.",
    )


class ShapeRecipe(ContractModel):
    """Parts of a shape from a closed list of operations, with its own triangle budget."""

    schema_: Literal["music-world.shape.v1"] = Field(default="music-world.shape.v1", alias="schema")
    name: RecipeName = Field(description="Referenced by templates as the kind `recipe:<name>`.")
    parts: list[Part] = Field(default=[], max_length=8, description="Legacy operations; `nodes` is the editable form.")
    nodes: list[PartNode] = Field(
        default=[], max_length=MAX_NODES, description="Part tree (flat, parents first). Built after `parts`."
    )
    variants: list[RecipeVariant] = Field(
        default=[], max_length=MAX_VARIANTS, description="Looks picked by a placed object's `variant` index (0-based)."
    )
    model: ModelBlock | None = Field(
        default=None, description="Authored GLB drawn with the nodes; its parts are edited through `overrides`."
    )
    budget: ShapeBudget = ShapeBudget()
    footprint: float = Field(
        default=DEFAULT_FOOTPRINT_M,
        ge=0.1,
        le=1.5,
        description="Side of the unit footprint in metres on the plate: wide shapes (a whale, a wreck) use more.",
    )
    height_scale: float = Field(
        default=1,
        ge=0.1,
        le=2,
        description="Multiplies the instance height (0.5 to 1.5 m by default): below 1 makes a squat shape.",
    )

    def triangle_count(self) -> int:
        return sum(p.triangle_count() for p in self.parts) + sum(n.triangle_count() for n in self.nodes)

    @model_validator(mode="after")
    def _node_tree(self) -> "ShapeRecipe":
        if not self.parts and not self.nodes and self.model is None:
            raise ValueError("recipe needs at least one part, node or model")
        depth: dict[str, int] = {}
        operation = {n.id: n.operation for n in self.nodes}
        for node in self.nodes:
            if node.id in depth:
                raise ValueError(f"nodes: duplicate id {node.id}")
            if node.parent is None:
                depth[node.id] = 1
                continue
            if node.parent not in depth:
                raise ValueError(f"nodes: parent {node.parent} of {node.id} must be an earlier node")
            if node.operation != "add" and operation[node.parent] != "add":
                raise ValueError(f"nodes: {node.id} cannot combine into {node.parent}, which is itself combined")
            depth[node.id] = depth[node.parent] + 1
            if depth[node.id] > MAX_NODE_DEPTH:
                raise ValueError(f"nodes: {node.id} is deeper than {MAX_NODE_DEPTH} levels")
        return self

    @model_validator(mode="after")
    def _within_budget(self) -> "ShapeRecipe":
        triangles = self.triangle_count()
        if triangles > self.budget.max_triangles:
            raise ValueError(f"recipe needs {triangles} triangles, budget is {self.budget.max_triangles}")
        return self
