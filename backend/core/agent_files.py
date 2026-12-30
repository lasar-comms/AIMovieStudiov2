"""
Files that an AI agent keeps for a project: its journal and the film's working files.

The agent's skills write them to AIMovieProgress/<key>/, outside the project folder. The rules for the place, the key,
and the identity of a film follow .agents/skills/aimovie-guide/scripts/journal.cjs.
"""

import json
import logging
import os
import re
import shutil
from pathlib import Path
from typing import Dict, List, Optional
from uuid import uuid4

STUDIO_DIR = Path(__file__).resolve().parent.parent.parent
KEY = re.compile(r"(draft-[a-f0-9-]{36}|project-[a-f0-9]{64})")

logger = logging.getLogger("uvicorn.error")


def progress_dir() -> Path:
    configured = os.environ.get("AIMOVIE_PROGRESS_DIR")
    return Path(configured) if configured else Path(os.environ.get("AIMOVIE_ROOT") or STUDIO_DIR) / "AIMovieProgress"


def _is_folder(path: Path) -> bool:
    # A link could lead out of the progress folder.
    return path.is_dir() and not path.is_symlink()


def _read_journal(path: Path) -> Optional[dict]:
    """The journal in a film folder, or an old journal that lies beside the folders."""
    try:
        if _is_folder(path):
            journals = [entry for entry in path.iterdir() if entry.suffix == ".json"]
            if len(journals) != 1:
                return None
            path = journals[0]
        if path.is_symlink() or not path.is_file():
            return None
        data = json.loads(path.read_text(encoding="utf-8-sig"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def _belongs(journal: dict, project_id: str, created_at: Optional[str]) -> bool:
    # A deleted project's ID can be used again, so the ID alone does not name a film.
    if journal.get("projectId") != project_id:
        return False
    if created_at:
        return journal.get("createdAt") == created_at
    link = journal.get("identityLink")
    return isinstance(link, dict) and link.get("projectId") == project_id


def find_agent_files(project_id: str, created_at: Optional[str]) -> List[Path]:
    """Film folders, and old journals beside them, that belong to exactly this project."""
    folder = progress_dir()
    if not folder.is_dir():
        return []
    entries = {entry.name: entry for entry in folder.iterdir()}
    found = []
    for key in sorted({name.removesuffix(".json") for name in entries}):
        if not KEY.fullmatch(key):
            continue
        places = [entries[name] for name in (key, key + ".json") if name in entries]
        journals = [journal for journal in map(_read_journal, places) if journal]
        if any(_belongs(journal, project_id, created_at) for journal in journals):
            found.extend(places)
    return found


def count_files(paths: List[Path]) -> int:
    return sum(sum(len(files) for _, _, files in os.walk(path)) if _is_folder(path) else 1 for path in paths)


def set_aside(paths: List[Path]) -> Dict[Path, Path]:
    """Rename the files so that the agent no longer sees them, and they can still be put back."""
    moved: Dict[Path, Path] = {}
    try:
        for path in paths:
            target = path.with_name(f".deleted-{uuid4()}")
            path.rename(target)
            moved[path] = target
    except OSError:
        put_back(moved)
        raise
    return moved


def put_back(moved: Dict[Path, Path]) -> None:
    for path, target in moved.items():
        target.rename(path)


def erase(moved: Dict[Path, Path]) -> bool:
    """Delete files that were set aside. False means that some are still on the disk."""
    complete = True
    for target in moved.values():
        try:
            if _is_folder(target):
                shutil.rmtree(target)
            else:
                target.unlink()
        except OSError:
            complete = False
            logger.exception("Could not delete the agent's files: %s", target)
    return complete
