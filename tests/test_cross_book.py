import unittest
from datetime import datetime, timedelta

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from core import _generate_study_queue_sql, set_skip_cross_book
from models import Base, Book, BookWord, StudyRecord, Word
from study_summary import compute_study_summary


class CrossBookTest(unittest.TestCase):
    def test_skip_only_successful_latest_study_in_another_book(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            db.execute(text("CREATE TABLE user_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)"))
            db.add_all([Book(id=1, book_name="First"), Book(id=2, book_name="Second")])
            for word_id, english in enumerate(("shared", "forgot", "current"), 1):
                db.add(Word(id=word_id, english=english, phonetic="", chinese="释义", example_en="", example_cn="",
                            study_status="learning", review_count=2,
                            next_review=datetime.now() - timedelta(days=1)))
                db.add_all(BookWord(book_id=book_id, word_id=word_id) for book_id in (1, 2))
            db.add_all([
                StudyRecord(word_id=1, book_id=1, result="know", review_stage=0),
                StudyRecord(word_id=2, book_id=1, result="know", review_stage=0),
                StudyRecord(word_id=2, book_id=1, result="unknown", review_stage=0),
                StudyRecord(word_id=3, book_id=2, result="too_easy", review_stage=0),
            ])
            db.commit()
            words = lambda book: {item["english"] for item in _generate_study_queue_sql(db, book)}
            self.assertEqual(words(2), {"shared", "forgot", "current"})
            set_skip_cross_book(db, True)
            self.assertEqual(words(2), {"forgot", "current"})
            self.assertEqual(words(1), {"shared", "forgot"})
            self.assertEqual(compute_study_summary(db, 2)["total_tasks"], 2)
            set_skip_cross_book(db, False)
            self.assertEqual(words(2), {"shared", "forgot", "current"})
