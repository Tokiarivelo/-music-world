"""No GPL / AGPL dependency (the repository is MIT); Blender is only ever run as an external program (spec 13, 4.2)."""

import re
from importlib import metadata
from pathlib import Path

import music_world


def _licence_text(distribution: metadata.Distribution) -> str:
    md = distribution.metadata
    classifiers = [c for c in md.get_all("Classifier") or [] if c.startswith("License")]
    return " ".join([md.get("License-Expression") or "", *classifiers, (md.get("License") or "")[:120]])


def test_no_installed_python_dependency_is_gpl_or_agpl() -> None:
    copyleft = re.compile(r"\b(A?GPL)\b", re.IGNORECASE)
    found = [
        (d.metadata["Name"], text)
        for d in metadata.distributions()
        if (text := _licence_text(d)) and copyleft.search(text.replace("LGPL", "").replace("Lesser General Public", ""))
    ]
    assert found == []


def test_blender_is_never_imported_by_the_api() -> None:
    root = Path(music_world.__file__).parent
    importers = [
        str(p.relative_to(root))
        for p in root.rglob("*.py")
        if re.search(r"^\s*(import|from)\s+bpy\b", p.read_text(), re.MULTILINE) and p.name != "blender_convert.py"
    ]
    assert importers == []
