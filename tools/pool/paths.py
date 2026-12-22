"""Where the pool's questions and answers live: a private folder outside this repository.

Set OSUWON_PRIVATE to use another place; the default is a folder named osuwon-private beside the repository.
"""
import os

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PRIVATE = os.environ.get("OSUWON_PRIVATE") or os.path.abspath(os.path.join(REPO, "..", "osuwon-private"))
POOL = os.path.join(PRIVATE, "pool")
CASES = os.path.join(PRIVATE, "cases")
