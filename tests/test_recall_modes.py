from datetime import datetime, timedelta, timezone
import unittest

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session

from core import _generate_study_queue_sql, count_next_day_recall
from models import Base, Book, BookWord, DailyStats, LearningEvent, Word, WordMemoryState
from routers.words import record_study
from schemas import StudyRequest


class RecallModesTest(unittest.TestCase):
    def test_only_yesterday_first_seen_due_and_not_reviewed_today(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        now = datetime.now().replace(hour=12, minute=0, second=0, microsecond=0)
        today_utc = now.replace(hour=0).astimezone(timezone.utc).replace(tzinfo=None)
        yesterday_utc = today_utc - timedelta(days=1)
        with Session(engine) as db:
            db.execute(text("CREATE TABLE user_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)"))
            for word_id in range(1, 9):
                status = "new" if word_id == 8 else "learning"
                due = now + timedelta(seconds=1) if word_id == 6 else now
                db.add(Word(id=word_id, english=f"word{word_id}", phonetic="", chinese="释义",
                            example_en="", example_cn="", study_status=status,
                            review_count=0 if word_id == 8 else 1, next_review=due))
                db.add(BookWord(book_id=2 if word_id == 7 else 1, word_id=word_id))
            records = [
                (1, yesterday_utc, "know"), (2, today_utc - timedelta(seconds=1), "unknown"),
                (3, yesterday_utc - timedelta(seconds=1), "know"), (3, yesterday_utc, "know"),
                (4, yesterday_utc, "know"), (4, today_utc, "know"),
                (5, today_utc, "know"), (6, yesterday_utc, "know"), (7, yesterday_utc, "know"),
            ]
            for word_id, timestamp, result in records:
                db.execute(text("INSERT INTO study_records (word_id, book_id, result, studied_at) VALUES (:word,1,:result,:stamp)"),
                           {"word": word_id, "result": result, "stamp": timestamp.strftime("%Y-%m-%d %H:%M:%S")})
            db.commit()
            self.assertEqual(count_next_day_recall(db, 1, now), 2)
            self.assertEqual([item["id"] for item in _generate_study_queue_sql(db, 1, mode="next-day", now=now)], [2, 1])
            self.assertEqual([item["id"] for item in _generate_study_queue_sql(db, 1, mode="new", now=now)], [8])

    def test_spelling_lapse_reschedules_once_without_counting_toward_daily_goal(self):
        engine = create_engine("sqlite://")
        Base.metadata.create_all(engine)
        with Session(engine) as db:
            db.execute(text("CREATE TABLE user_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)"))
            db.add(Book(id=1, book_name="First", is_active=True))
            db.add_all(Word(id=word_id, english=word, phonetic="", chinese="释义", example_en="", example_cn="")
                       for word_id, word in ((1, "sample"), (2, "forgotten")))
            db.commit()
            ordinary = StudyRequest(word_id="sample", result="know", session_id="round", idempotent=True)
            record_study(ordinary, db)
            replay = ordinary.model_copy(update={"result": "unknown"})
            self.assertEqual(record_study(replay, db)["recorded_result"], "know")
            db.rollback()
            record_study(StudyRequest(word_id="forgotten", result="unknown", session_id="round"), db)
            before = db.query(WordMemoryState).filter_by(word_id=1).one()
            original_reps, original_lapses, original_due = before.reps, before.lapses, before.due
            db.rollback()
            request = StudyRequest(word_id="sample", result="unknown", session_id="round", spelling_lapse=True)
            self.assertEqual(record_study(request, db)["message"], "Review scheduled")
            self.assertEqual(record_study(request, db)["message"], "Already scheduled")
            db.rollback()
            self.assertEqual(record_study(StudyRequest(word_id="forgotten", result="unknown", session_id="round",
                                                        spelling_lapse=True), db)["message"], "Already scheduled")
            db.rollback()
            after = db.query(WordMemoryState).filter_by(word_id=1).one()
            self.assertEqual(after.reps, original_reps + 1)
            self.assertEqual(after.lapses, original_lapses + 1)
            self.assertLess(after.due, original_due)
            self.assertEqual(db.get(Word, 1).next_review, after.due)
            self.assertEqual(db.query(DailyStats).one().words_studied, 2)
            self.assertEqual(db.query(DailyStats).one().total_reviews, 2)
            self.assertEqual(db.query(LearningEvent).filter_by(source_type="spelling_lapse").count(), 1)
