"""Known job kinds. Analysis stages add their own kinds here."""

DEMO_JOB_KIND = "demo"
ANALYZE_PROJECT_JOB_KIND = "analyze_project"
SEARCH_LYRICS_JOB_KIND = "search_lyrics"

# Short jobs run on their own queue (and worker) so they never wait behind a Demucs analysis.
LIGHT_JOB_KINDS = frozenset({DEMO_JOB_KIND, SEARCH_LYRICS_JOB_KIND})
