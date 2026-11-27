"""Local-only desktop account endpoints."""

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, SecretStr

from cloud_account import AccountError, account_service
from cloud_progress import cloud_progress
from auto_progress import configure, enabled_owner, read_state, record_backup, run_auto_backup
from progress_backup import BackupError, apply_snapshot, bind_owner, decode_snapshot, encode_snapshot, make_snapshot
from backup_utils import create_sqlite_backup
from database import DATABASE_PATH
from contextlib import closing, contextmanager
from uuid import uuid4
import sqlite3


router = APIRouter(prefix='/api/account', tags=['account'])


class EmailBody(BaseModel):
    email: str = Field(min_length=3, max_length=120)


class CodeBody(BaseModel):
    code: str = Field(min_length=6, max_length=6)


class PasswordLoginBody(BaseModel):
    email: str = Field(min_length=3, max_length=120)
    password: SecretStr


class PasswordBody(BaseModel):
    new_password: SecretStr
    confirm_password: SecretStr
    code: str = Field(min_length=6, max_length=6)
    old_password: SecretStr = SecretStr('')


class ProfileBody(BaseModel):
    account_uid: str = Field(min_length=1, max_length=128)
    nickname: str = Field(max_length=48)
    avatar: str = Field(max_length=24)


def safe_call(action, *args):
    try:
        return action(*args)
    except AccountError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.get('')
def current_account():
    return {'user': account_service.current_user()}


@router.get('/profile')
def current_profile():
    return {'user': safe_call(account_service.refresh_profile)}


@router.put('/profile')
def update_profile(body: ProfileBody):
    return {'user': safe_call(account_service.update_profile, body.account_uid, body.nickname, body.avatar)}


@router.post('/send-code')
def send_code(body: EmailBody):
    return safe_call(account_service.send_code, body.email)


@router.post('/complete')
def complete(body: CodeBody):
    return {'user': safe_call(account_service.complete, body.code)}


@router.post('/password-login')
def password_login(body: PasswordLoginBody):
    return {'user': safe_call(account_service.sign_in_with_password,
                              body.email, body.password.get_secret_value())}


@router.post('/password-code')
def password_code():
    return safe_call(account_service.send_password_code)


@router.post('/set-password')
def set_password(body: PasswordBody):
    return {'user': safe_call(account_service.set_password,
                              body.new_password.get_secret_value(),
                              body.confirm_password.get_secret_value(),
                              body.code, body.old_password.get_secret_value())}


@router.post('/sign-out')
def sign_out():
    account_service.sign_out()
    return {'ok': True}


class ProgressBody(BaseModel):
    revision: str | None = Field(default=None, pattern=r'^[a-f0-9]{32}$')
    account_uid: str = Field(min_length=1, max_length=128)


class AutoBackupBody(BaseModel):
    account_uid: str = Field(min_length=1, max_length=128)
    enabled: bool


@contextmanager
def progress_session(expected_uid=None):
    with account_service.lock:
        user = account_service.current_user()
        if not user or not account_service.access_token:
            raise HTTPException(status_code=401, detail='请先登录再使用云备份。')
        if expected_uid is not None and expected_uid != user['uid']:
            raise HTTPException(status_code=409, detail='账号已切换，请刷新设置后重试。')
        try:
            yield user['uid'], account_service.access_token
        except BackupError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except (sqlite3.Error, OSError) as exc:
            raise HTTPException(status_code=500, detail='暂时无法处理本机学习记录，请重试。') from exc


def local_progress_db(write=True):
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.execute('PRAGMA foreign_keys=ON')
    connection.execute('BEGIN IMMEDIATE' if write else 'BEGIN')
    return connection


def automatic_tick():
    if not account_service.lock.acquire(blocking=False):
        return
    try:
        with closing(local_progress_db(write=False)) as connection, connection:
            uid = enabled_owner(connection)
        if uid is not None:
            user = account_service.current_user()
            if user and user['uid'] == uid and account_service.access_token:
                run_auto_backup(uid, account_service.access_token, lambda: local_progress_db(write=False), cloud_progress)
    finally:
        account_service.lock.release()


def automatic_status(connection, uid):
    state = read_state(connection, uid)
    return {key: state[key] for key in ('enabled', 'status')} | {'account_uid': uid}


@router.get('/progress-backup/automatic')
def get_automatic_backup():
    with progress_session() as (uid, _token):
        with closing(local_progress_db(write=False)) as connection, connection:
            return automatic_status(connection, uid)


@router.put('/progress-backup/automatic')
def set_automatic_backup(body: AutoBackupBody):
    with progress_session(body.account_uid) as (uid, _token):
        with closing(local_progress_db()) as connection, connection:
            configure(connection, uid, body.enabled)
            return automatic_status(connection, uid)


@router.get('/progress-backup')
def get_progress_backup():
    with progress_session() as (uid, token):
        return {'backup': cloud_progress.read(uid, token), 'account_uid': uid}


@router.post('/progress-backup')
def save_progress_backup(body: ProgressBody):
    with progress_session(body.account_uid) as (uid, token):
        with closing(local_progress_db()) as connection, connection:
            bind_owner(connection, uid)
            snapshot = make_snapshot(connection)
            if not any(snapshot['tables'].values()):
                raise BackupError('这台电脑还没有可备份的内置词书学习进度。')
            payload = encode_snapshot(snapshot)
        backup = cloud_progress.save(uid, token, payload, body.revision)
        with closing(local_progress_db()) as connection, connection:
            record_backup(connection, uid, backup['revision'], payload)
        return {'backup': backup}


@router.post('/progress-backup/restore')
def restore_progress_backup(body: ProgressBody):
    with progress_session(body.account_uid) as (uid, token):
        backup = cloud_progress.read(uid, token, with_payload=True)
        if not backup or backup.get('revision') != body.revision:
            raise BackupError('云备份已变化，请刷新后再试。')
        snapshot = decode_snapshot(backup.get('payload'))
        with closing(local_progress_db()) as connection, connection:
            bind_owner(connection, uid)
            apply_snapshot(connection, snapshot)
            record_backup(connection, uid, backup['revision'], encode_snapshot(make_snapshot(connection)))
            recovery = DATABASE_PATH.with_name(f'pre-cloud-restore-{uuid4().hex}.db')
            create_sqlite_backup(DATABASE_PATH, recovery)
        return {'ok': True}
