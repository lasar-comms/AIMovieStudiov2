"""
AI Movie Studio 2 - Project Routes

Projects are stored as directories under the Vault.
Each project directory contains assets/, shots.json, scenes.json, timeline.json, etc.
"""

import os
import re
from datetime import datetime
from pathlib import Path
from typing import Annotated, List, Literal, Optional

from fastapi import APIRouter, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.routing import APIRoute
from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator

from core import agent_files
from core.logic.approved_look import (
    MAX_REVISION, ApprovedLookError, ProjectIdentity, project_lifecycle, snapshot, sync_approval,
)
from core.studio_error import StudioError

router = APIRouter()

VAULT_DIR = Path(__file__).resolve().parent.parent / "assets"


class ProjectCreate(BaseModel):
    name: str
    description: str = ""


class ProjectResponse(BaseModel):
    id: str
    name: str
    description: str
    created_at: str
    asset_count: int
    shot_count: int


# Cyrillic letters in project ids. Without this every such name became "untitled".
_CYRILLIC = {
    "а": "a", "б": "b", "в": "v", "г": "h", "ґ": "g", "д": "d", "е": "e", "є": "ie",
    "ж": "zh", "з": "z", "и": "y", "і": "i", "ї": "i", "й": "i", "к": "k", "л": "l",
    "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u",
    "ф": "f", "х": "kh", "ц": "ts", "ч": "ch", "ш": "sh", "щ": "shch", "ь": "",
    "ю": "iu", "я": "ia", "ё": "e", "ъ": "", "ы": "y", "э": "e", "'": "", "’": "", "ʼ": "",
}


def _slugify(name: str) -> str:
    latin = name.strip().lower()
    if re.search(r"[\u0400-\u04ff]", latin):
        latin = "".join(_CYRILLIC.get(ch, ch) for ch in latin)
    slug = re.sub(r"[^a-z0-9_-]+", "_", latin).strip("_")
    return slug or "untitled"


def _free_project_id(name: str) -> str:
    """Pick an id for a new project.

    Different names can shorten to the same id, so those get a numeric suffix.
    The same name twice is still refused.
    """
    base = _slugify(name)
    candidate, n = base, 2
    while _project_dir(candidate).exists():
        taken_by = _read_project_meta(_project_dir(candidate)).get("name", candidate)
        if taken_by.strip().lower() == name.strip().lower():
            raise HTTPException(status_code=409, detail=f"A project named “{taken_by}” already exists. Choose another name.")
        candidate, n = f"{base}_{n}", n + 1
    return candidate


def _project_dir(project_id: str) -> Path:
    return VAULT_DIR / project_id


def _read_project_meta(project_dir: Path) -> dict:
    meta_file = project_dir / "project.json"
    if meta_file.exists():
        import json
        with open(meta_file, "r", encoding="utf-8") as f:
            return json.load(f)
    return {}


def _write_project_meta(project_dir: Path, meta: dict) -> None:
    meta_file = project_dir / "project.json"
    import json
    with open(meta_file, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)


def _count_assets(project_dir: Path) -> int:
    assets_file = project_dir / "assets.json"
    if assets_file.exists():
        import json
        with open(assets_file, "r", encoding="utf-8") as f:
            data = json.load(f)
            return len(data) if isinstance(data, list) else 0
    return 0


def _count_shots(project_dir: Path) -> int:
    shots_file = project_dir / "shots.json"
    if shots_file.exists():
        import json
        with open(shots_file, "r", encoding="utf-8") as f:
            data = json.load(f)
            return len(data) if isinstance(data, list) else 0
    return 0


# Registered at both "" and "/" so FastAPI never issues its slash-redirect.
# That redirect returns an absolute Location built from the host the backend
# was called on (http://localhost:8001/...). The browser is told to follow it
# directly, bypassing the Next.js proxy, which only resolves when the browser
# happens to be on the same machine as the backend.
@router.get("", response_model=List[ProjectResponse], include_in_schema=False)
@router.get("/", response_model=List[ProjectResponse])
async def list_projects():
    """List all projects in the Vault."""
    projects = []
    if not VAULT_DIR.exists():
        return projects

    for entry in sorted(VAULT_DIR.iterdir()):
        if not entry.is_dir():
            continue
        if entry.name.startswith("__") or entry.name.startswith("."):
            continue

        meta = _read_project_meta(entry)
        projects.append(ProjectResponse(
            id=entry.name,
            name=meta.get("name", entry.name),
            description=meta.get("description", ""),
            created_at=meta.get("created_at", datetime.utcnow().isoformat()),
            asset_count=_count_assets(entry),
            shot_count=_count_shots(entry),
        ))

    return projects


# Registered at both "" and "/" so FastAPI never issues its slash-redirect.
# That redirect returns an absolute Location built from the host the backend
# was called on (http://localhost:8001/...). The browser is told to follow it
# directly, bypassing the Next.js proxy, which only resolves when the browser
# happens to be on the same machine as the backend.
@router.post("", response_model=ProjectResponse, include_in_schema=False)
@router.post("/", response_model=ProjectResponse)
async def create_project(body: ProjectCreate):
    """Create a new project directory in the Vault."""
    project_id = _free_project_id(body.name)
    project_dir = _project_dir(project_id)

    project_dir.mkdir(parents=True, exist_ok=True)
    (project_dir / "assets").mkdir(exist_ok=True)

    meta = {
        "name": body.name,
        "description": body.description,
        "created_at": datetime.utcnow().isoformat(),
    }
    _write_project_meta(project_dir, meta)

    return ProjectResponse(
        id=project_id,
        name=body.name,
        description=body.description,
        created_at=meta["created_at"],
        asset_count=0,
        shot_count=0,
    )


@router.delete("/{project_id}")
async def delete_project(
    project_id: str,
    # Only the studio's window offers this. An agent removes its files with its own command and consent.
    delete_agent_files: bool = Query(False, include_in_schema=False),
):
    """Delete a project and all its data."""
    try:
        with project_lifecycle(VAULT_DIR, project_id) as project_dir:
            return _delete_project(project_dir, project_id, delete_agent_files)
    except ApprovedLookError as error:
        if error.code == "project_not_found":
            raise HTTPException(status_code=404, detail="Project not found") from None
        raise


def _delete_project(project_dir: Path, project_id: str, delete_agent_files: bool):
    import shutil
    moved = {}
    if delete_agent_files:
        created_at = _read_project_meta(project_dir).get("created_at")
        try:
            moved = agent_files.set_aside(agent_files.find_agent_files(project_id, created_at))
        except OSError as error:
            raise HTTPException(
                status_code=500, detail="The AI agent’s files could not be deleted, so the project was kept.",
            ) from error
    try:
        shutil.rmtree(project_dir)
    except OSError:
        agent_files.put_back(moved)
        raise
    result = {"status": "deleted", "project_id": project_id}
    if delete_agent_files:
        result["agent_files_deleted"] = agent_files.erase(moved)
    return result


@router.get("/{project_id}/agent-files")
async def get_agent_files(project_id: str):
    """Count the journal and working files that an AI agent keeps for a project."""
    project_dir = _project_dir(project_id)
    if not project_dir.exists():
        raise HTTPException(status_code=404, detail="Project not found")

    created_at = _read_project_meta(project_dir).get("created_at")
    return {"file_count": agent_files.count_files(agent_files.find_agent_files(project_id, created_at))}


@router.get("/{project_id}", response_model=ProjectResponse)
async def get_project(project_id: str):
    """Get details for a single project."""
    project_dir = _project_dir(project_id)
    if not project_dir.exists():
        raise HTTPException(status_code=404, detail="Project not found")

    meta = _read_project_meta(project_dir)
    return ProjectResponse(
        id=project_id,
        name=meta.get("name", project_id),
        description=meta.get("description", ""),
        created_at=meta.get("created_at", datetime.utcnow().isoformat()),
        asset_count=_count_assets(project_dir),
        shot_count=_count_shots(project_dir),
    )


_LOOK_REFUSALS = {
    "project_not_found": (404, "project.not_found", "The target film could not be found."),
    "invalid_approval": (
        422, "look.approval_invalid", "Check the approval revision, visual text and film identity.",
    ),
    "identity_conflict": (
        409, "look.approval_conflict", "The approval remains pending. Reconcile the film and approval revision.",
    ),
    "approval_conflict": (
        409, "look.approval_conflict", "The approval remains pending. Reconcile the film and approval revision.",
    ),
    "look_unavailable": (
        503, "look.sync_unavailable",
        "The approval remains pending. Synchronise it again when the studio can save it.",
    ),
}


class ApprovedLookRoute(APIRoute):
    """Refuse without repeating the input. The standard validation error would return the look text."""

    def get_route_handler(self):
        handle = super().get_route_handler()

        async def handle_safely(request):
            try:
                return await handle(request)
            except RequestValidationError:
                code = "invalid_approval"
            except ApprovedLookError as error:
                code = error.code
            raise StudioError(*_LOOK_REFUSALS[code])

        return handle_safely


look_router = APIRouter(prefix="/{project_id}/approved-look", route_class=ApprovedLookRoute)
NonEmpty = Annotated[str, Field(min_length=1)]


class LookBinding(BaseModel):
    model_config = ConfigDict(extra="forbid")

    confirmed: Literal[True]


class LookBindingResponse(BaseModel):
    legacy_instance_id: str


class LookApprovalSync(BaseModel):
    model_config = ConfigDict(extra="forbid")

    approval_revision: Annotated[StrictInt, Field(ge=0, le=MAX_REVISION)]
    look_text: NonEmpty
    project_created_at: Optional[NonEmpty] = None
    legacy_instance_id: Optional[NonEmpty] = None

    @model_validator(mode="after")
    def _one_identity(self):
        if (self.project_created_at is None) == (self.legacy_instance_id is None):
            raise ValueError("Provide exactly one film identity.")
        return self


class LookApprovalAcknowledgement(BaseModel):
    approval_revision: int


# Plain functions, so that waiting for the film's lock does not stop other requests.
@look_router.post("/bind", response_model=LookBindingResponse)
def bind_approved_look(project_id: str, body: LookBinding):
    """Return the stable identity of a film without a creation date, after the director confirmed it."""
    identity = snapshot(VAULT_DIR, project_id).identity
    if identity.legacy_instance_id is None:
        raise ApprovedLookError("identity_conflict")
    return LookBindingResponse(legacy_instance_id=identity.legacy_instance_id)


@look_router.put("", response_model=LookApprovalAcknowledgement)
def sync_approved_look(project_id: str, body: LookApprovalSync):
    """Make an approved film look effective for generation."""
    look = sync_approval(
        VAULT_DIR, ProjectIdentity(project_id, body.project_created_at, body.legacy_instance_id),
        body.approval_revision, body.look_text,
    )
    return LookApprovalAcknowledgement(approval_revision=look.approval_revision)


router.include_router(look_router)
