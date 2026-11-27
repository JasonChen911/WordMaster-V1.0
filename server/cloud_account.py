"""Email OTP account access through CloudBase's documented HTTP API.

The local desktop server owns the session. The browser never receives CloudBase
tokens, and no service key is embedded in the application.
"""

import re
import threading
import time

import httpx
import keyring


ENV_ID = 'wordmaster-prod-d2fv9mvb7377f3ae'
BASE_URL = f'https://{ENV_ID}.api.tcloudbasegateway.com/auth/v1'
KEYRING_SERVICE = 'WordMaster/Account'
EMAIL_RE = re.compile(r'^[^\s@]{1,80}@[A-Za-z0-9.-]+\.[A-Za-z]{2,10}$')
PROFILE_AVATAR_URL = 'https://jasonchen911.github.io/#wordmaster-avatar-v1-'
PROFILE_AVATARS = {'fox', 'frog', 'cat', 'capybara', 'pigeon', 'red-panda'}


class AccountError(Exception):
    def __init__(self, message, code=''):
        super().__init__(message)
        self.code = code


class CloudGateway:
    def request(self, method, path, payload=None, access_token=None):
        headers = {'Accept': 'application/json'}
        if access_token:
            headers['Authorization'] = f'Bearer {access_token}'
        try:
            response = httpx.request(method, BASE_URL + path, json=payload,
                                     headers=headers, timeout=12)
            body = response.json()
        except (httpx.HTTPError, ValueError) as exc:
            raise AccountError('暂时无法连接登录服务，请检查网络后重试。') from exc
        code = ''
        if isinstance(body, dict):
            for value in (body.get('error'), body.get('code')):
                if isinstance(value, str) and value.strip():
                    code = value.strip().lower()
                    break
        if response.is_error or not isinstance(body, dict) or body.get('error'):
            if response.status_code >= 500:
                raise AccountError('登录服务暂时不可用，请稍后重试。', code)
            if response.status_code == 429 or code == 'invalid_status':
                raise AccountError('尝试次数过多，请稍后再试。', code)
            if code == 'captcha_required':
                raise AccountError('云端要求图形验证码，当前版本暂不支持。请稍后重试。', code)
            if (code in ('invalid_verification_code', 'invalid_code', 'otp_expired')
                    or (path == '/verification/verify' and code == 'invalid_argument')
                    or (path in ('/signin', '/signup') and code == 'invalid_grant'
                        and 'verification_token' in (payload or {}))):
                raise AccountError('验证码不正确或已过期，请检查后重试，或重新获取。', code)
            if code == 'invalid_password' and path == '/user/password':
                raise AccountError('当前密码不正确。', code)
            if path == '/signin' and 'password' in (payload or {}) and code in (
                    'invalid_password', 'invalid_username_or_password', 'invalid_credentials', 'not_found', 'invalid_grant'):
                raise AccountError('邮箱或密码不正确。', code)
            if path == '/signin' and 'password' in (payload or {}) and code == 'password_not_set':
                raise AccountError('此账号尚未设置密码，请使用邮箱验证码登录。', code)
            if code == 'weak_password':
                raise AccountError('密码强度不足，请使用大小写字母、数字和符号。', code)
            if code == 'invalid_request_source':
                raise AccountError('云端拒绝了请求来源，请联系开发者检查环境配置。')
            raise AccountError('登录服务暂时不可用，请稍后重试。', code)
        return body


class AccountService:
    def __init__(self, gateway=None, vault=None, now=None):
        self.gateway = gateway or CloudGateway()
        self.vault = vault or keyring
        self.now = now or time.time
        self.lock = threading.RLock()
        self.challenge = None
        self.password_challenge_at = 0
        self.access_token = None
        self.access_expires_at = 0
        self.user = None

    def send_code(self, email):
        email = (email or '').strip().lower()
        if not EMAIL_RE.fullmatch(email):
            raise AccountError('请输入正确的邮箱地址。')
        with self.lock:
            if self.challenge and self.now() - self.challenge['sent_at'] < 60:
                raise AccountError('请等待 60 秒后再发送验证码。')
            result = self.gateway.request('POST', '/verification',
                                          {'email': email, 'target': 'ANY'})
            if not result.get('verification_id'):
                raise AccountError('验证码发送失败，请稍后重试。')
            self.challenge = {'email': email, 'id': result['verification_id'],
                              'is_user': bool(result.get('is_user')),
                              'sent_at': self.now()}
            return {'email': email, 'expires_in': result.get('expires_in', 600)}

    def complete(self, code):
        if not re.fullmatch(r'\d{6}', str(code or '')):
            raise AccountError('请输入 6 位数字验证码。')
        with self.lock:
            challenge = self.challenge
            if not challenge or self.now() - challenge['sent_at'] > 600:
                self.challenge = None
                raise AccountError('验证码已过期，请重新获取。')
            verified = self.gateway.request('POST', '/verification/verify', {
                'verification_id': challenge['id'], 'verification_code': code})
            token = verified.get('verification_token')
            if not token:
                raise AccountError('验证码校验失败，请重新获取。')
            path = '/signin' if challenge['is_user'] else '/signup'
            payload = {'verification_token': token}
            if not challenge['is_user']:
                payload['email'] = challenge['email']
            session = self.gateway.request('POST', path, payload)
            user = self._accept_session(session, challenge['email'])
            self.challenge = None
            return user

    def sign_in_with_password(self, email, password):
        email = (email or '').strip().lower()
        if not EMAIL_RE.fullmatch(email) or not password or len(password) > 128:
            raise AccountError('请输入邮箱和密码。')
        with self.lock:
            session = self.gateway.request('POST', '/signin',
                                           {'username': email, 'password': password})
            return self._accept_session(session, email)

    def _accept_session(self, session, fallback_email):
        access = session.get('access_token')
        refresh = session.get('refresh_token')
        if not access or not refresh:
            raise AccountError('登录服务未返回完整会话，请稍后重试。')
        profile = self.gateway.request('GET', '/user/me', access_token=access)
        user = self._public_user(profile, fallback_email)
        try:
            self.vault.set_password(KEYRING_SERVICE, 'refresh_token', refresh)
        except Exception as exc:
            raise AccountError('无法安全保存登录状态，请检查系统凭据服务。') from exc
        self.access_token = access
        self.access_expires_at = self.now() + max(0, int(session.get('expires_in', 7200)) - 60)
        self.user = user
        self.password_challenge_at = 0
        return user

    @staticmethod
    def _public_user(profile, fallback_email=''):
        uid = str(profile.get('sub') or profile.get('user_id') or '')
        if not uid:
            raise AccountError('登录服务未返回账号信息，请稍后重试。')
        nickname = profile.get('name') or profile.get('nickname')
        picture = profile.get('picture') or profile.get('avatar_url')
        avatar = picture[len(PROFILE_AVATAR_URL):] if isinstance(picture, str) and picture.startswith(PROFILE_AVATAR_URL) else ''
        personal = {'nickname': nickname if isinstance(nickname, str) else '',
                    'avatar': avatar if avatar in PROFILE_AVATARS else ''}
        return {'uid': uid, 'email': profile.get('email') or fallback_email,
                'has_password': bool(profile.get('has_password')),
                'profile': personal if personal['nickname'] or avatar in PROFILE_AVATARS or avatar == 'default' else None}

    def refresh_profile(self):
        with self.lock:
            user = self.current_user()
            if not user:
                return None
            profile = self.gateway.request('GET', '/user/me', access_token=self.access_token)
            refreshed = self._public_user(profile, user['email'])
            if refreshed['uid'] != user['uid']:
                raise AccountError('账号已切换，请重新打开账号页。')
            self.user = refreshed
            return refreshed

    def update_profile(self, expected_uid, nickname, avatar):
        nickname = nickname.strip()
        if nickname and not 2 <= len(nickname) <= 24:
            raise AccountError('昵称须为 2–24 个字符。')
        if avatar and avatar not in PROFILE_AVATARS:
            raise AccountError('请选择内置头像。')
        with self.lock:
            user = self.current_user()
            if not user or user['uid'] != expected_uid:
                raise AccountError('账号已切换，请重新打开账号页。')
            payload = {'avatar_url': PROFILE_AVATAR_URL + (avatar or 'default')}
            if nickname:
                payload['nickname'] = nickname
            self.gateway.request('POST', '/user/basic/edit', payload, self.access_token)
            updated = self.refresh_profile()
            if not updated or not updated['profile'] or updated['profile']['avatar'] != avatar or (
                    nickname and updated['profile']['nickname'] != nickname):
                raise AccountError('云端尚未确认资料更新，请刷新后再试。')
            return updated

    def send_password_code(self):
        with self.lock:
            if not self.current_user():
                raise AccountError('请先登录账号。')
            if self.now() - self.password_challenge_at < 60:
                raise AccountError('请等待 60 秒后再发送验证码。')
            self.gateway.request('POST', '/user/reauthenticate',
                                 {'verify_opt': 'email_code'}, self.access_token)
            self.password_challenge_at = self.now()
            return {'email': self.user['email'], 'expires_in': 300}

    def set_password(self, password, confirmation, code, old_password=''):
        with self.lock:
            if not self.current_user():
                raise AccountError('请先登录账号。')
            if not self.password_challenge_at or self.now() - self.password_challenge_at > 300:
                raise AccountError('请先获取新的邮箱验证码。')
            if not re.fullmatch(r'\d{6}', str(code or '')):
                raise AccountError('请输入 6 位数字验证码。')
            if password != confirmation:
                raise AccountError('两次输入的密码不一致。')
            if (not isinstance(password, str) or not 8 <= len(password) <= 64
                    or not re.search(r'[A-Z]', password)
                    or not re.search(r'[a-z]', password)
                    or not re.search(r'\d', password)
                    or not re.search(r'[^A-Za-z0-9\s]', password)):
                raise AccountError('密码需为 8–64 位，包含大小写字母、数字和符号。')
            if self.user['has_password'] and not old_password:
                raise AccountError('修改密码时请输入旧密码。')
            payload = {'new_password': password, 'confirm_password': confirmation,
                       'verify_code': code}
            if self.user['has_password']:
                payload['old_password'] = old_password
            self.gateway.request('PATCH', '/user/password', payload, self.access_token)
            self.user = {**self.user, 'has_password': True}
            self.password_challenge_at = 0
            return self.user

    def current_user(self):
        with self.lock:
            if self.user and self.access_token and self.now() < self.access_expires_at:
                return self.user
            try:
                refresh = self.vault.get_password(KEYRING_SERVICE, 'refresh_token')
            except Exception:
                return None
            if not refresh:
                return None
            try:
                session = self.gateway.request('POST', '/token', {
                    'grant_type': 'refresh_token', 'refresh_token': refresh})
                access = session['access_token']
                # CloudBase rotates refresh tokens; store the replacement now.
                self.vault.set_password(KEYRING_SERVICE, 'refresh_token',
                                        session['refresh_token'])
                profile = self.gateway.request('GET', '/user/me', access_token=access)
                user = self._public_user(profile)
                self.access_token = access
                self.access_expires_at = self.now() + max(0, int(session.get('expires_in', 7200)) - 60)
                self.user = user
                return user
            except AccountError as exc:
                # Preserve a valid session when the network is merely unavailable.
                if exc.code == 'invalid_grant':
                    try:
                        self.vault.delete_password(KEYRING_SERVICE, 'refresh_token')
                    except Exception:
                        pass
                return None
            except Exception:
                return None

    def sign_out(self):
        with self.lock:
            if self.access_token:
                try:
                    self.gateway.request('POST', '/user/signout', {}, self.access_token)
                except AccountError:
                    pass
            try:
                self.vault.delete_password(KEYRING_SERVICE, 'refresh_token')
            except Exception:
                pass
            self.access_token = None
            self.access_expires_at = 0
            self.user = None
            self.challenge = None
            self.password_challenge_at = 0


account_service = AccountService()
