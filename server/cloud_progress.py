from uuid import uuid4

import httpx

from cloud_account import ENV_ID
from progress_backup import BackupError


URL = f'https://{ENV_ID}.api.tcloudbasegateway.com/v1/rdb/rest/wordmaster_progress_backup_v1'


class BackupConflict(BackupError):
    pass


class CloudProgress:
    def __init__(self, request=httpx.request):
        self.request = request

    def _request(self, token, method, params, data=None):
        headers = {'Authorization': f'Bearer {token}', 'Accept': 'application/json',
                   'Prefer': 'return=representation'}
        try:
            response = self.request(method, URL, params=params, json=data, headers=headers, timeout=20)
            if response.status_code == 409:
                raise BackupConflict('云备份已变化，请刷新后再试。')
            response.raise_for_status()
            rows = response.json()
            if not isinstance(rows, list) or len(rows) > 1 or any(not isinstance(row, dict) for row in rows):
                raise ValueError
        except (httpx.HTTPError, ValueError) as exc:
            raise BackupError('暂时无法访问云备份，请检查登录和网络后重试。') from exc
        return rows[0] if rows else None

    def read(self, uid, token, with_payload=False):
        columns = 'revision,updated_at,payload' if with_payload else 'revision,updated_at'
        return self._request(token, 'GET', {'uid': f'eq.{uid}', 'select': columns})

    def save(self, uid, token, payload, previous_revision):
        metadata = {'select': 'revision,updated_at'}
        data = {'payload': payload, 'revision': uuid4().hex}
        if previous_revision:
            params = {**metadata, 'uid': f'eq.{uid}', 'revision': f'eq.{previous_revision}'}
            result = self._request(token, 'PATCH', params, data)
        else:
            result = self._request(token, 'POST', metadata, {**data, 'uid': uid})
        if result is None:
            raise BackupConflict('云备份已变化，请刷新后再试。')
        if result.get('revision') != data['revision']:
            raise BackupError('云端未能确认保存结果，请刷新后重试。')
        return result


cloud_progress = CloudProgress()
