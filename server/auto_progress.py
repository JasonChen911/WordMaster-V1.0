from contextlib import closing
from hashlib import sha256

from cloud_progress import BackupConflict
from progress_backup import BackupError, bind_owner, encode_snapshot, make_snapshot


def ensure_state(db):
    db.execute('''CREATE TABLE IF NOT EXISTS progress_backup_auto (
        uid TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0,
        revision TEXT, digest TEXT, status TEXT NOT NULL DEFAULT 'waiting'
    )''')


def read_state(db, uid):
    ensure_state(db)
    row = db.execute('SELECT enabled, revision, digest, status FROM progress_backup_auto WHERE uid=?', (uid,)).fetchone()
    if row is None:
        return dict(enabled=False, revision=None, digest=None, status='waiting')
    return dict(enabled=bool(row[0]), revision=row[1], digest=row[2], status=row[3])


def enabled_owner(db):
    ensure_state(db)
    row = db.execute('SELECT uid FROM progress_backup_auto WHERE enabled=1 AND status<>?', ('conflict',)).fetchone()
    return row[0] if row else None


def configure(db, uid, enabled):
    ensure_state(db)
    if enabled:
        bind_owner(db, uid)
    db.execute('''INSERT INTO progress_backup_auto (uid, enabled) VALUES (?, ?)
        ON CONFLICT(uid) DO UPDATE SET enabled=excluded.enabled''', (uid, int(enabled)))


def digest_for(payload):
    return sha256(payload.encode('ascii')).hexdigest()


def record_backup(db, uid, revision, payload):
    ensure_state(db)
    db.execute('''INSERT INTO progress_backup_auto (uid, revision, digest, status) VALUES (?, ?, ?, 'saved')
        ON CONFLICT(uid) DO UPDATE SET revision=excluded.revision, digest=excluded.digest, status=excluded.status''',
        (uid, revision, digest_for(payload)))


def run_auto_backup(uid, token, connect, cloud):
    try:
        with closing(connect()) as db, db:
            if enabled_owner(db) != uid:
                return
            state = read_state(db, uid)
            snapshot = make_snapshot(db)
            if not any(snapshot['tables'].values()):
                return
        payload = encode_snapshot(snapshot)
        if digest_for(payload) == state['digest']:
            return
        backup = cloud.save(uid, token, payload, state['revision'])
    except BackupConflict:
        status = 'conflict'
    except BackupError:
        status = 'retry'
    else:
        with closing(connect()) as db, db:
            record_backup(db, uid, backup['revision'], payload)
        return
    with closing(connect()) as db, db:
        db.execute('UPDATE progress_backup_auto SET status=? WHERE uid=?', (status, uid))
