from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class ModelAsset:
    """An imported 3D model: the stored GLB is rebuilt from validated data (docs/decisions/003-model-import.md)."""

    id: str  # `a_<32 hex>`, the `model.file` of a recipe
    owner_id: str
    name: str
    license: str
    author: str | None
    size_bytes: int
    triangles: int
    sha256: str
    created_at: datetime

    @property
    def key(self) -> str:
        return f"models/{self.id}.glb"
