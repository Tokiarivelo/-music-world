"""Haunted Hollow featured Halloween template with custom 3D part-tree recipes."""

from music_world.schemas.template import WorldTemplate
from music_world.templates.domain.specification import relative_luminance, store_errors
from music_world.templates.infrastructure.featured_catalog import HAUNTED_HOLLOW_STORE_ID, FileFeaturedCatalog


def test_haunted_hollow_template_is_featured_valid_and_has_recipes() -> None:
    [hollow] = [t for t in FileFeaturedCatalog().all() if t.id == HAUNTED_HOLLOW_STORE_ID]
    doc = hollow.document
    template = WorldTemplate.model_validate(doc)
    assert hollow.featured and template.id == "haunted-hollow"
    assert store_errors(doc) == [] and template.license == "CC-BY-4.0"
    assert relative_luminance(template.palette.background) < 0.01
    assert len(template.recipes) == 9
    assert template.fx.material == "polished"
    assert all(len(r.nodes) >= 4 for r in template.recipes)
    assert template.mappings[-1].when.model_dump(exclude_none=True) == {}
