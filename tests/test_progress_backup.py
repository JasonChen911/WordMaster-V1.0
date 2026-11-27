import sqlite3
import sys
import unittest
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'server'))

from cloud_progress import CloudProgress
from progress_backup import BackupError, TABLES, apply_snapshot, bind_owner, decode_snapshot, encode_snapshot, make_snapshot


def database(word_id, book_id):
    db = sqlite3.connect(':memory:')
    db.executescript('''
        CREATE TABLE words (id INTEGER PRIMARY KEY, english TEXT, chinese TEXT);
        CREATE TABLE books (id INTEGER PRIMARY KEY, file_name TEXT, is_builtin INTEGER);
        CREATE TABLE book_words (book_id INTEGER, word_id INTEGER);
    ''')
    for table, fields in TABLES.items():
        columns = ', '.join(field for field in fields if field != 'id')
        if table == 'words':
            for field in fields:
                db.execute(f'ALTER TABLE words ADD COLUMN {field}')
        else:
            db.execute(f'CREATE TABLE {table} (id INTEGER PRIMARY KEY, {columns})')
    db.execute('INSERT INTO words(id, english, chinese) VALUES (?, ?, ?)', (word_id, 'focus', '专注'))
    db.execute('INSERT INTO books VALUES (?, ?, 1)', (book_id, 'cet4.txt'))
    db.execute('INSERT INTO book_words VALUES (?, ?)', (book_id, word_id))
    return db


class ProgressBackupTest(unittest.TestCase):
    def test_shipping_database_can_export_without_changing_data(self):
        seed = Path(__file__).resolve().parents[1] / 'server' / 'wordmaster_seed.db'
        with sqlite3.connect(f'{seed.as_uri()}?mode=ro', uri=True) as source:
            snapshot = make_snapshot(source)
        self.assertEqual(decode_snapshot(encode_snapshot(snapshot)), snapshot)

    def test_stale_cloud_revision_cannot_overwrite(self):
        calls = []

        def request(method, url, **options):
            calls.append((method, options))
            return httpx.Response(200, json=[], request=httpx.Request(method, url))

        with self.assertRaisesRegex(BackupError, '已变化'):
            CloudProgress(request).save('account-one', 'test-token', 'payload', 'a' * 32)
        method, options = calls[0]
        self.assertEqual(method, 'PATCH')
        self.assertEqual(options['params']['uid'], 'eq.account-one')
        self.assertEqual(options['params']['revision'], 'eq.' + 'a' * 32)
        self.assertNotIn('uid', options['json'])
    def test_roundtrip_uses_stable_keys_and_refuses_to_replace_progress(self):
        source = database(4, 9)
        source.execute('INSERT INTO study_records (word_id, book_id, result) VALUES (4, 9, "know")')
        source.execute('INSERT INTO study_records (word_id, book_id, result) VALUES (4, 99, "fuzzy")')
        source.execute('INSERT INTO word_memory_state (word_id, due, reps) VALUES (4, "2026-12-01", 1)')
        snapshot = make_snapshot(source)
        target = database(7, 2)
        apply_snapshot(target, snapshot)
        self.assertEqual(target.execute('SELECT word_id, book_id, result FROM study_records').fetchall(), [(7, 2, 'know')])
        self.assertEqual(target.execute('SELECT word_id, due FROM word_memory_state').fetchall(), [(7, '2026-12-01')])
        with self.assertRaises(BackupError):
            apply_snapshot(target, snapshot)

    def test_local_owner_cannot_be_changed_by_signing_in_again(self):
        local = database(4, 9)
        bind_owner(local, 'account-one')
        bind_owner(local, 'account-one')
        with self.assertRaises(BackupError):
            bind_owner(local, 'account-two')

    def test_missing_word_does_not_partially_import(self):
        source = database(4, 9)
        source.execute('INSERT INTO study_records (word_id, book_id, result) VALUES (4, 9, "know")')
        snapshot = make_snapshot(source)
        target = database(7, 2)
        target.execute('UPDATE words SET english = "other"')
        with self.assertRaises(BackupError):
            apply_snapshot(target, snapshot)
        self.assertEqual(target.execute('SELECT count(*) FROM study_records').fetchone(), (0,))
