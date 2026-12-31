"""Store the effective film look under the project's private namespace."""

from contextlib import contextmanager
from dataclasses import asdict, dataclass
import json
import os
from pathlib import Path
import tempfile
from uuid import uuid4

if os.name == "nt":
    import msvcrt
else:
    import fcntl


PRIVATE_NAMESPACE = ".studio-private"
LOOK_FILENAME = "approved-look.json"
MAX_REVISION = 2**53 - 1


class ApprovedLookError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass(frozen=True)
class ProjectIdentity:
    project_id: str
    project_created_at: str | None = None
    legacy_instance_id: str | None = None


@dataclass(frozen=True)
class EffectiveLook:
    approval_revision: int
    look_text: str


@dataclass(frozen=True)
class LookSnapshot:
    identity: ProjectIdentity
    effective_look: EffectiveLook | None = None


def is_private_asset_path(path: Path, vault: Path) -> bool:
    """Reject both paths in the private namespace and aliases resolving there."""
    try:
        for relative in (path.relative_to(vault), path.resolve().relative_to(vault.resolve())):
            if any(segment.casefold() == PRIVATE_NAMESPACE for segment in relative.parts):
                return True
    except (ValueError, OSError, RuntimeError):
        return True
    return False


@contextmanager
def project_lifecycle(vault: Path, project_id: str):
    """Coordinate with deletion using a lock that survives directory recreation."""
    if (
        not project_id
        or Path(project_id).name != project_id
        or project_id.startswith(".")
    ):
        raise ApprovedLookError("project_not_found")
    if not vault.is_dir():
        raise ApprovedLookError("project_not_found")
    project = vault.resolve() / project_id
    lock_dir = vault.resolve() / PRIVATE_NAMESPACE / "locks"
    lock_dir.mkdir(parents=True, exist_ok=True)
    with (lock_dir / f"{project_id.casefold()}.lock").open("ab") as lock:
        if os.name == "nt":
            lock.seek(0)
            msvcrt.locking(lock.fileno(), msvcrt.LK_LOCK, 1)
        else:
            fcntl.flock(lock, fcntl.LOCK_EX)
        if not project.is_dir() or project.is_symlink():
            raise ApprovedLookError("project_not_found")
        yield project


def _read_json(path: Path) -> dict | None:
    try:
        with path.open(encoding="utf-8") as stream:
            value = json.load(stream)
    except FileNotFoundError:
        return None
    if not isinstance(value, dict):
        raise ValueError("Invalid project look record")
    return value


def _private_path(project: Path) -> Path:
    private_dir = project / PRIVATE_NAMESPACE
    record = private_dir / LOOK_FILENAME
    if private_dir.is_symlink() or record.is_symlink():
        raise ValueError("Invalid project look location")
    return record


def _valid_approval(revision: object, text: object) -> bool:
    return (
        isinstance(revision, int)
        and not isinstance(revision, bool)
        and 0 <= revision <= MAX_REVISION
        and isinstance(text, str)
        and bool(text.strip())
    )


def _read_snapshot(project: Path, *, bind_legacy: bool) -> LookSnapshot:
    metadata = _read_json(project / "project.json") or {}
    created_at = metadata.get("created_at")
    if created_at is not None and (not isinstance(created_at, str) or not created_at.strip()):
        raise ValueError("Invalid project creation time")

    path = _private_path(project)
    record = _read_json(path)
    if record is None:
        if created_at is not None:
            return LookSnapshot(ProjectIdentity(project.name, created_at))
        if not bind_legacy:
            raise ApprovedLookError("identity_conflict")
        snapshot = LookSnapshot(ProjectIdentity(project.name, legacy_instance_id=uuid4().hex))
        _write_snapshot(path, snapshot)
        return snapshot

    legacy_id = record["legacy_instance_id"]
    if (
        record["project_id"] != project.name
        or record["project_created_at"] != created_at
        or (created_at is None and (not isinstance(legacy_id, str) or not legacy_id))
        or (created_at is not None and legacy_id is not None)
    ):
        raise ValueError("Look record project identity mismatch")

    identity = ProjectIdentity(project.name, created_at, legacy_id)
    revision = record["approval_revision"]
    text = record["look_text"]
    if revision is None and text is None and created_at is None:
        return LookSnapshot(identity)
    if not _valid_approval(revision, text):
        raise ValueError("Invalid approval")
    return LookSnapshot(identity, EffectiveLook(revision, text))


def _write_snapshot(path: Path, snapshot: LookSnapshot) -> None:
    record = asdict(snapshot.identity)
    if snapshot.effective_look is None:
        record.update(approval_revision=None, look_text=None)
    else:
        record.update(asdict(snapshot.effective_look))

    path.parent.mkdir(mode=0o700, exist_ok=True)
    pending = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w", encoding="utf-8", dir=path.parent, delete=False
        ) as stream:
            pending = Path(stream.name)
            json.dump(record, stream, ensure_ascii=False)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(pending, path)
    finally:
        if pending is not None:
            pending.unlink(missing_ok=True)


def snapshot(vault: Path, project_id: str) -> LookSnapshot:
    try:
        with project_lifecycle(vault, project_id) as project:
            return _read_snapshot(project, bind_legacy=True)
    except (OSError, ValueError, KeyError):
        raise ApprovedLookError("look_unavailable") from None


def sync_approval(
    vault: Path,
    identity: ProjectIdentity,
    approval_revision: int,
    look_text: str,
) -> EffectiveLook:
    if not _valid_approval(approval_revision, look_text):
        raise ApprovedLookError("invalid_approval")
    candidate = EffectiveLook(approval_revision, look_text)
    try:
        with project_lifecycle(vault, identity.project_id) as project:
            current = _read_snapshot(project, bind_legacy=False)
            if current.identity != identity:
                raise ApprovedLookError("identity_conflict")
            effective = current.effective_look
            if effective == candidate:
                return effective
            if effective is not None and approval_revision <= effective.approval_revision:
                raise ApprovedLookError("approval_conflict")
            _write_snapshot(_private_path(project), LookSnapshot(identity, candidate))
    except (OSError, ValueError, KeyError):
        raise ApprovedLookError("look_unavailable") from None
    return candidate
