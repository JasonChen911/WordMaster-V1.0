import shutil
import sqlite3
import tempfile
import unittest
from pathlib import Path

from test_progress_backup import database
from auto_progress import configure, read_state, run_auto_backup, record_backup
from cloud_progress import BackupConflict
from progress_backup import BackupError


class FakeCloud:
    def __init__(self):
        self.revision = None
        self.calls = []
        self.offline = False

    def save(self, uid, token, payload, revision):
        self.calls.append((uid, revision))
        if self.offline:
            raise BackupError('offline')
        if revision != self.revision:
            raise BackupConflict('stale')
        self.revision = f'{len(self.calls):032x}'
        return {'revision': self.revision}


class AutoProgressTest(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.mkdtemp()
        self.addCleanup(shutil.rmtree, self.directory)
        self.path = Path(self.directory) / 'test.db'
        source = database(1, 1)
        source.commit()
        with self.connect() as dest:
            source.backup(dest)
        source.close()
        dest.close()
        self.cloud = FakeCloud()

    def connect(self):
        return sqlite3.connect(self.path)

    def update(self, count):
        with self.connect() as db:
            db.execute('UPDATE words SET review_count=?', (count,))
        db.close()

    def enable(self):
        with self.connect() as db:
            configure(db, 'owner', True)
        db.close()

    def tick(self, uid='owner'):
        run_auto_backup(uid, 'token', self.connect, self.cloud)
        with self.connect() as db:
            state = read_state(db, 'owner')
        db.close()
        return state

    def test_only_opted_in_owner_and_changed_progress_are_uploaded(self):
        self.update(1)
        self.tick()
        self.enable()
        self.tick('other')
        self.assertEqual(self.cloud.calls, [])
        self.assertEqual(self.tick()['status'], 'saved')
        self.tick()
        self.assertEqual(self.cloud.calls, [('owner', None)])
        self.update(2)
        prior = self.cloud.revision
        self.assertEqual(self.tick()['status'], 'saved')
        self.assertEqual(self.cloud.calls[-1], ('owner', prior))

    def test_empty_device_does_not_upload(self):
        self.enable()
        self.tick()
        self.assertEqual(self.cloud.calls, [])

    def test_offline_retries_but_foreign_revision_pauses_until_manual_rebase(self):
        self.enable()
        self.update(1)
        self.cloud.offline = True
        self.assertEqual(self.tick()['status'], 'retry')
        self.cloud.offline = False
        self.assertEqual(self.tick()['status'], 'saved')
        self.cloud.revision = 'a' * 32
        self.update(2)
        self.assertEqual(self.tick()['status'], 'conflict')
        self.tick()
        self.assertEqual(len(self.cloud.calls), 3)
        with self.connect() as db:
            record_backup(db, 'owner', self.cloud.revision, 'manual-payload')
        db.close()
        self.assertEqual(self.tick()['status'], 'saved')
        self.assertEqual(self.cloud.calls[-1], ('owner', 'a' * 32))

    def test_first_automatic_backup_cannot_replace_an_existing_cloud_backup(self):
        self.cloud.revision = 'b' * 32
        self.enable()
        self.update(1)
        self.assertEqual(self.tick()['status'], 'conflict')
        self.assertEqual(self.cloud.revision, 'b' * 32)
