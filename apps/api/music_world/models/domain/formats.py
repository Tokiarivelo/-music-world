"""Which file is it? Decided from the first bytes and the extension; a converter only ever sees a known format."""

from enum import StrEnum


class ModelFormat(StrEnum):
    GLB = "glb"
    FBX = "fbx"
    OBJ = "obj"
    USD = "usd"


CONVERTED = frozenset({ModelFormat.FBX, ModelFormat.OBJ, ModelFormat.USD})
_FBX_MAGIC = b"Kaydara FBX Binary  \x00"
_USDC_MAGIC = b"PXR-USDC"
_USDA_MAGIC = b"#usda"
_USD_EXTENSIONS = {"usd", "usda", "usdc"}


def detect_format(data: bytes, filename: str) -> ModelFormat | None:
    """The format of the upload, or `None` when it is none we accept (ASCII FBX, USDZ archives and the rest)."""
    if data[:4] == b"glTF":
        return ModelFormat.GLB
    if data.startswith(_FBX_MAGIC):
        return ModelFormat.FBX
    extension = filename.rsplit(".", 1)[-1].lower() if "." in filename else ""
    if data.startswith((_USDC_MAGIC, _USDA_MAGIC)) and extension in _USD_EXTENSIONS:
        return ModelFormat.USD
    if extension == "obj" and b"\x00" not in data[:4096] and _looks_like_obj(data[:4096]):
        return ModelFormat.OBJ
    return None


def _looks_like_obj(head: bytes) -> bool:
    try:
        text = head.decode("utf-8")
    except UnicodeDecodeError:
        return False
    lines = [ln.strip() for ln in text.splitlines() if ln.strip() and not ln.lstrip().startswith("#")]
    return bool(lines) and all(ln.split(None, 1)[0] in _OBJ_KEYWORDS for ln in lines[:20] if " " in ln or ln)


_OBJ_KEYWORDS = frozenset(
    {
        "v",
        "vt",
        "vn",
        "vp",
        "f",
        "l",
        "p",
        "o",
        "g",
        "s",
        "usemtl",
        "mtllib",
        "cstype",
        "deg",
        "curv",
        "curv2",
        "surf",
        "end",
    }
)
