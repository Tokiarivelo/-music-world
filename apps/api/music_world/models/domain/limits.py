"""Limits of an imported model (docs/decisions/003-model-import.md). Mirrored by the web import dialog."""

MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_INPUT_TRIANGLES = 60_000
MAX_INPUT_VERTICES = 120_000
MAX_TRIANGLES = 6_000
MAX_NODES = 64
MAX_MESHES = 24
MAX_MATERIALS = 16
MAX_MORPH_TARGETS = 16
MAX_MORPH_NAMES = 8
MAX_NODE_DEPTH = 8
MAX_EXTENT_M = 100.0
MAX_NAME_LENGTH = 40
MAX_MODELS_PER_USER = 20
MAX_BYTES_PER_USER = 20 * 1024 * 1024
ALLOWED_EXTENSIONS = frozenset({"KHR_materials_emissive_strength"})
LICENSES = ("CC0-1.0", "CC-BY-4.0", "CC-BY-SA-4.0", "MIT", "own")
LICENSES_WITHOUT_AUTHOR = frozenset({"CC0-1.0", "own"})
