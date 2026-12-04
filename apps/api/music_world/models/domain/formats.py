"""Which file is it? Decided from the first bytes and the extension; a converter only ever sees a known format."""

from enum import StrEnum


class ModelFormat(StrEnum):
    GLB = "glb"
    FBX = "fbx"
    OBJ = "obj"
    USD = "usd"
    BLEND = "blend"
    PY = "py"  # a Blender Python script that builds the object: user code, run only in the jail and only when enabled


CONVERTED = frozenset({ModelFormat.FBX, ModelFormat.OBJ, ModelFormat.USD, ModelFormat.BLEND, ModelFormat.PY})
MAX_SCRIPT_BYTES = 256 * 1024
_BLEND_MAGIC = b"BLENDER"
_COMPRESSED_MAGICS = (b"\x28\xb5\x2f\xfd", b"\x1f\x8b")  # zstd (Blender 3.0+), gzip (older)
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
    if data.startswith(_BLEND_MAGIC) or (extension == "blend" and data.startswith(_COMPRESSED_MAGICS)):
        return ModelFormat.BLEND
    if extension == "py" and _looks_like_script(data):
        return ModelFormat.PY
    if data.startswith((_USDC_MAGIC, _USDA_MAGIC)) and extension in _USD_EXTENSIONS:
        return ModelFormat.USD
    if extension == "obj" and b"\x00" not in data[:4096] and _looks_like_obj(data[:4096]):
        return ModelFormat.OBJ
    return None


def _looks_like_script(data: bytes) -> bool:
    if not data or len(data) > MAX_SCRIPT_BYTES or b"\x00" in data:
        return False
    try:
        data.decode("utf-8")
    except UnicodeDecodeError:
        return False
    return True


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
