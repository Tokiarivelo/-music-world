"""model_assets: imported 3D models (id, owner, licence, author, size, triangles, hash)

Revision ID: 0008_model_assets
Revises: 0007_songs_catalog
"""

import sqlalchemy as sa
from alembic import op

revision = "0008_model_assets"
down_revision = "0007_songs_catalog"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "model_assets",
        sa.Column("id", sa.String(34), primary_key=True),
        sa.Column("owner_id", sa.Uuid(as_uuid=False), nullable=False),
        sa.Column("name", sa.String(40), nullable=False),
        sa.Column("license", sa.String(16), nullable=False),
        sa.Column("author", sa.String(80), nullable=True),
        sa.Column("size_bytes", sa.Integer(), nullable=False),
        sa.Column("triangles", sa.Integer(), nullable=False),
        sa.Column("sha256", sa.String(64), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_model_assets_owner_id", "model_assets", ["owner_id"])


def downgrade() -> None:
    op.drop_index("ix_model_assets_owner_id", table_name="model_assets")
    op.drop_table("model_assets")
