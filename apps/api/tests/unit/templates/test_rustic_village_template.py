"""Sunlit Village featured template with headless-Blender village models."""

from music_world.schemas.template import WorldTemplate
from music_world.templates.domain.specification import store_errors
from music_world.templates.infrastructure.featured_catalog import RUSTIC_VILLAGE_STORE_ID, FileFeaturedCatalog


def test_rustic_village_template_is_featured_valid_and_polished() -> None:
    [village] = [t for t in FileFeaturedCatalog().all() if t.id == RUSTIC_VILLAGE_STORE_ID]
    doc = village.document
    template = WorldTemplate.model_validate(doc)
    assert village.featured and template.id == "rustic-village"
    assert store_errors(doc) == [] and template.license == "CC-BY-4.0"
    assert template.fx.material == "polished"
    assert len(template.recipes) == 14  # five village pieces, bench, stall, planter, fountain, and the zoo (gate + four animals)
