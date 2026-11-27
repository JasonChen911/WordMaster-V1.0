import base64
import binascii
import json
import sqlite3
import zlib


TABLES = {
    'words': ('difficulty', 'next_review', 'review_count', 'correct_count', 'review_stage',
              'last_reviewed_at', 'accuracy_rate', 'proficiency', 'is_favorite', 'is_mastered', 'study_status'),
    'study_records': ('word_id', 'book_id', 'result', 'review_stage', 'studied_at'),
    'learning_events': ('word_id', 'book_id', 'session_id', 'timestamp', 'activity_type', 'result', 'rating',
                        'response_time_ms', 'error_type', 'source_type', 'fsrs_before', 'fsrs_after',
                        'client_version', 'algorithm_version', 'created_at'),
    'mistake_records': ('word_id', 'source', 'mistake_type', 'count', 'first_occurred_at',
                        'last_occurred_at', 'last_session_id'),
    'word_memory_state': ('word_id', 'state', 'step', 'stability', 'difficulty', 'due', 'last_review',
                          'reps', 'lapses', 'updated_at'),
    'daily_stats': ('date', 'words_studied', 'words_mastered', 'correct_count', 'total_reviews', 'minutes_studied'),
}
MAX_JSON = 32 * 1024 * 1024
MAX_PAYLOAD = 2 * 1024 * 1024


class BackupError(Exception):
    pass


def bind_owner(db, uid):
    db.execute('CREATE TABLE IF NOT EXISTS progress_backup_owner (slot INTEGER PRIMARY KEY CHECK(slot=1), uid TEXT NOT NULL)')
    owner = db.execute('SELECT uid FROM progress_backup_owner WHERE slot=1').fetchone()
    if owner is not None and owner[0] != uid:
        raise BackupError('这台电脑的学习进度已绑定其他账号，不能用于当前账号的云备份或恢复。')
    db.execute('INSERT OR IGNORE INTO progress_backup_owner VALUES (1, ?)', (uid,))


def catalog(db):
    books = dict(db.execute('SELECT id, lower(file_name) FROM books WHERE is_builtin=1 AND file_name <> \'\''))
    words = dict(db.execute('SELECT DISTINCT w.id, lower(w.english) FROM words w JOIN book_words bw ON bw.word_id=w.id '
                            'JOIN books b ON b.id=bw.book_id WHERE b.is_builtin=1 AND b.file_name <> \'\''))
    pairs = set(db.execute('SELECT book_id, word_id FROM book_words'))
    return books, words, pairs


def make_snapshot(db):
    books, words, pairs = catalog(db)
    data = {}
    excluded_study = False
    for table, fields in TABLES.items():
        if table == 'daily_stats':
            data[table] = [] if excluded_study else [list(row) for row in db.execute(
                f'SELECT {", ".join(fields)} FROM daily_stats ORDER BY date')]
            continue
        id_field = 'id' if table == 'words' else 'word_id'
        condition = (" WHERE coalesce(review_count,0)>0 OR coalesce(is_favorite,0)=1 OR coalesce(is_mastered,0)=1 "
                     "OR coalesce(study_status,'new')<>'new'" if table == 'words' else '')
        rows = []
        for raw in db.execute(f'SELECT {id_field}, {", ".join(fields)} FROM {table}{condition} ORDER BY id'):
            word_id, *values = raw
            if word_id not in words:
                excluded_study |= table == 'study_records'
                continue
            if 'word_id' in fields:
                values[fields.index('word_id')] = words[word_id]
            else:
                values.insert(0, words[word_id])
            if 'book_id' in fields:
                index = fields.index('book_id')
                book_id = values[index]
                if book_id and (book_id not in books or (book_id, word_id) not in pairs):
                    excluded_study |= table == 'study_records'
                    continue
                values[index] = books[book_id] if book_id else None
            rows.append(values)
        data[table] = rows
    return {'version': 1, 'tables': data}


def encode_snapshot(snapshot):
    raw = json.dumps(snapshot, ensure_ascii=False, allow_nan=False, separators=(',', ':')).encode()
    if len(raw) > MAX_JSON:
        raise BackupError('学习记录超过本版本支持的备份大小。')
    payload = base64.b64encode(zlib.compress(raw)).decode('ascii')
    if len(payload) > MAX_PAYLOAD:
        raise BackupError('学习记录超过本版本支持的备份大小。')
    return payload


def decode_snapshot(payload):
    try:
        if not isinstance(payload, str) or len(payload) > MAX_PAYLOAD:
            raise ValueError
        decoder = zlib.decompressobj()
        raw = decoder.decompress(base64.b64decode(payload, validate=True), MAX_JSON + 1)
        if len(raw) > MAX_JSON or not decoder.eof or decoder.unused_data:
            raise ValueError
        return json.loads(raw)
    except (ValueError, RecursionError, binascii.Error, zlib.error) as exc:
        raise BackupError('这份云备份格式无效，未修改本机数据。') from exc


def apply_snapshot(db, snapshot):
    if not isinstance(snapshot, dict) or snapshot.get('version') != 1:
        raise BackupError('这份云备份与当前版本不兼容。')
    data = snapshot.get('tables')
    if not isinstance(data, dict) or data.keys() != TABLES.keys():
        raise BackupError('这份云备份不完整，未修改本机数据。')
    if any(make_snapshot(db)['tables'].values()) or db.execute('SELECT 1 FROM daily_stats LIMIT 1').fetchone():
        raise BackupError('本机已有内置词书学习进度。首版只允许在没有进度的设备上恢复，不会覆盖现有记录。')
    books, words, pairs = catalog(db)
    book_ids = {name: key for key, name in books.items()}
    word_ids = {name: key for key, name in words.items()}
    operations = []
    for table, fields in TABLES.items():
        rows = data[table]
        if not isinstance(rows, list):
            raise BackupError('这份云备份的记录格式无效。')
        for row in rows:
            size = len(fields) + (table == 'words')
            if (not isinstance(row, list) or len(row) != size or
                    any(value is not None and type(value) not in (str, int, float) for value in row)):
                raise BackupError('这份云备份的记录格式无效。')
            values = list(row)
            if table == 'daily_stats':
                if not isinstance(values[0], str) or any(type(value) is not int or value < 0 for value in values[1:]):
                    raise BackupError('这份云备份的统计格式无效。')
                operations.append((f'INSERT INTO daily_stats ({", ".join(fields)}) VALUES (?, ?, ?, ?, ?, ?)', values))
                continue
            word_index = fields.index('word_id') if 'word_id' in fields else 0
            word_id = word_ids.get(values[word_index])
            if word_id is None:
                raise BackupError('本机词库与备份不匹配，未恢复任何学习记录。')
            values[word_index] = word_id
            if 'book_id' in fields:
                index = fields.index('book_id')
                if values[index] is None:
                    values[index] = 0
                else:
                    book_id = book_ids.get(values[index])
                    if book_id is None or (book_id, word_id) not in pairs:
                        raise BackupError('本机词书与备份不匹配，未恢复任何学习记录。')
                    values[index] = book_id
            if table == 'words':
                sql = f'UPDATE words SET {", ".join(field + "=?" for field in fields)} WHERE id=?'
                values = values[1:] + [word_id]
            else:
                sql = f'INSERT INTO {table} ({", ".join(fields)}) VALUES ({", ".join("?" for field in fields)})'
            operations.append((sql, values))
    db.execute('SAVEPOINT import_progress')
    try:
        for sql, values in operations:
            db.execute(sql, values)
    except (ValueError, OverflowError, ArithmeticError, sqlite3.Error) as exc:
        db.execute('ROLLBACK TO import_progress')
        raise BackupError('备份内容不能恢复，未修改本机数据。') from exc
    finally:
        db.execute('RELEASE import_progress')
