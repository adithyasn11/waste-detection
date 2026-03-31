# TODO: Implement in Phase 3 — ML Engine & FastAPI Core
#
# Responsibilities:
#   - Upload image/video files to Supabase Storage (waste-media bucket)
#   - Upload model weights to Supabase Storage (model-weights bucket)
#   - Generate signed URLs for private media access
#   - Delete media on report deletion
#
# Buckets:
#   waste-media/images/{uuid}.jpg
#   waste-media/videos/{uuid}.mp4
#   waste-media/thumbnails/{uuid}.jpg
#   waste-media/cleanup-proofs/{uuid}.jpg
#   model-weights/{version_name}.pt
