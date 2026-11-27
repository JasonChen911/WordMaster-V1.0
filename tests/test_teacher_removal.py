import sqlite3
import unittest
from pathlib import Path


class TeacherRemovalTest(unittest.TestCase):
    def test_seed_has_no_classroom_tables_and_keeps_learning_tables(self):
        seed = Path(__file__).resolve().parents[1] / "server" / "wordmaster_seed.db"
        with sqlite3.connect(f"{seed.as_uri()}?mode=ro", uri=True) as db:
            tables = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        self.assertFalse({"courses", "students", "student_word_stats"} & tables)
        self.assertTrue({"books", "book_words", "study_records"} <= tables)

    def test_teacher_is_not_shipped(self):
        root = Path(__file__).resolve().parents[1]
        for name in ("server/routers/teacher.py", "server/teacher_seed.py", "web/src/pages/Teacher.jsx"):
            self.assertFalse((root / name).exists())
        self.assertNotIn('"/teacher"', (root / "web/src/App.jsx").read_text(encoding="utf-8"))
        self.assertNotIn("include_router(teacher", (root / "server/app.py").read_text(encoding="utf-8"))
