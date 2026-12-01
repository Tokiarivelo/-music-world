"""An imported model is referenced by a recipe through `model.file = a_<32 hex>` (13-authored-models 4.5)."""

import pytest
from pydantic import ValidationError

from music_world.schemas.shape import ShapeRecipe


def _recipe(file: str) -> dict[str, object]:
    return {"schema": "music-world.shape.v1", "name": "my_elephant", "parts": [], "nodes": [], "model": {"file": file}}


def test_a_recipe_may_name_an_imported_model() -> None:
    recipe = ShapeRecipe.model_validate(_recipe("a_" + "12" * 16))
    assert recipe.model is not None and recipe.model.file == "a_" + "12" * 16


@pytest.mark.parametrize("file", ["../etc/passwd", "A_UPPER", "a b", "x" * 49, "", "https://evil.example/a"])
def test_a_model_file_can_never_be_a_path_or_a_url(file: str) -> None:
    with pytest.raises(ValidationError):
        ShapeRecipe.model_validate(_recipe(file))
