"""
Run from the backend folder: python -m unittest tests.test_agent_files
"""

import asyncio
import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi import HTTPException

from api import routes_projects

CREATED = "2026-12-01T10:00:00.123456"


class AgentFilesTest(unittest.TestCase):
    def setUp(self):
        self.base = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.base, ignore_errors=True)
        self.vault, self.progress = self.base / "vault", self.base / "progress"
        self.progress.mkdir()
        for patcher in (patch.object(routes_projects, "VAULT_DIR", self.vault),
                        patch.dict(os.environ, {"AIMOVIE_PROGRESS_DIR": str(self.progress)})):
            patcher.start()
            self.addCleanup(patcher.stop)
        self.project("fox", {"name": "Fox", "created_at": CREATED})

    def project(self, project_id, meta):
        folder = self.vault / project_id
        folder.mkdir(parents=True)
        (folder / "project.json").write_text(json.dumps(meta), encoding="utf-8")

    def journal(self, digit, project_id="fox", created_at=CREATED, **more):
        folder = self.progress / ("project-" + digit * 64)
        (folder / "files" / "notes").mkdir(parents=True)
        (folder / "Лис.json").write_text(
            json.dumps({"projectId": project_id, "createdAt": created_at, **more}), encoding="utf-8")
        (folder / "files" / "notes" / "look.md").write_text("Fog")
        return folder

    def count(self, project_id="fox"):
        return asyncio.run(routes_projects.get_agent_files(project_id))["file_count"]

    def delete(self, project_id="fox", agent=True):
        return asyncio.run(routes_projects.delete_project(project_id, delete_agent_files=agent))

    def test_a_project_without_an_agent_has_no_files(self):
        self.assertEqual(self.count(), 0)
        self.progress.rmdir()
        self.assertEqual(self.count(), 0)
        self.assertEqual(self.delete(agent=False), {"status": "deleted", "project_id": "fox"})

    def test_agent_files_stay_without_consent(self):
        folder = self.journal("a")
        self.assertEqual(self.count(), 2)
        self.delete(agent=False)
        self.assertFalse((self.vault / "fox").exists())
        self.assertTrue((folder / "files/notes/look.md").exists())

    def test_consent_deletes_only_the_files_of_this_project(self):
        mine = self.journal("a")
        others = [self.journal("b", project_id="wolf"), self.journal("c", created_at="2025-01-01T00:00:00")]
        record = self.progress / "setup.json"
        record.write_text("{}")
        self.assertTrue(self.delete()["agent_files_deleted"])
        self.assertFalse(mine.exists())
        self.assertEqual(sorted(self.progress.iterdir()), sorted([*others, record]))

    def test_an_old_journal_beside_its_folder_goes_with_the_folder(self):
        key = "draft-" + "a" * 36
        (self.progress / (key + ".json")).write_text(json.dumps({"projectId": "fox", "createdAt": CREATED}))
        (self.progress / key / "files").mkdir(parents=True)
        (self.progress / key / "files" / "look.md").write_text("Fog")
        self.assertEqual(self.count(), 2)
        self.delete()
        self.assertEqual(list(self.progress.iterdir()), [])

    def test_a_project_without_a_date_needs_a_confirmed_link(self):
        self.project("old", {"name": "Old"})
        unsure = self.journal("a", project_id="old", created_at=None)
        linked = self.journal("b", project_id="old", created_at=None, identityLink={"projectId": "old"})
        self.delete("old")
        self.assertTrue(unsure.exists())
        self.assertFalse(linked.exists())

    def test_damaged_journals_and_links_are_left_alone(self):
        damaged = self.journal("a")
        (damaged / "Лис.json").write_text("{")
        outside = self.journal("b").rename(self.base / "outside")
        link = self.progress / ("project-" + "b" * 64)
        try:
            link.symlink_to(outside, target_is_directory=True)
        except OSError:
            self.skipTest("Links are not available")
        self.assertEqual(self.count(), 0)
        self.delete()
        self.assertTrue(damaged.exists() and link.is_symlink() and outside.exists())

    def test_agent_files_return_when_the_project_cannot_be_deleted(self):
        folder = self.journal("a")
        with patch("shutil.rmtree", side_effect=PermissionError), self.assertRaises(PermissionError):
            self.delete()
        self.assertEqual(list(self.progress.iterdir()), [folder])
        self.assertEqual(self.count(), 2)

    def test_the_project_stays_when_agent_files_cannot_be_moved(self):
        self.journal("a")
        with patch.object(Path, "rename", side_effect=PermissionError), self.assertRaises(HTTPException):
            self.delete()
        self.assertTrue((self.vault / "fox").exists())

    def test_an_incomplete_deletion_is_reported(self):
        self.journal("a")
        remove = shutil.rmtree

        def fail_for_agent(path, *args, **kwargs):
            if Path(path).name.startswith(".deleted-"):
                raise PermissionError
            remove(path, *args, **kwargs)

        with patch("shutil.rmtree", fail_for_agent), self.assertLogs("uvicorn.error", "ERROR"):
            self.assertIs(self.delete()["agent_files_deleted"], False)

    def test_an_unknown_project_is_not_found(self):
        for action in (self.count, self.delete):
            with self.assertRaises(HTTPException) as caught:
                action("missing")
            self.assertEqual(caught.exception.status_code, 404)


if __name__ == "__main__":
    unittest.main()
