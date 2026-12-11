from celery import shared_task


@shared_task
def ingest_version(version_id):
    """Parse → chunk → embed → mark ready. Implemented in B5."""
