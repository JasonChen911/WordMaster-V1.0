import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'server'))
from cloud_account import AccountError, AccountService, CloudGateway, KEYRING_SERVICE


class CloudGatewayErrorsTest(unittest.TestCase):
    def assert_gateway_error(self, path, payload, status, body, message, code):
        with patch('cloud_account.httpx.request', return_value=httpx.Response(status, json=body)):
            with self.assertRaises(AccountError) as result:
                CloudGateway().request('POST', path, payload)
        self.assertEqual(str(result.exception), message)
        self.assertEqual(result.exception.code, code)

    def test_wrong_password_uses_credentials_message(self):
        for body in ({'error': 'invalid_username_or_password'}, {'code': 'INVALID_CREDENTIALS'}):
            with self.subTest(body=body):
                self.assert_gateway_error('/signin', {'username': 'test@example.com', 'password': 'not-real'},
                                          400, body, '邮箱或密码不正确。',
                                          (body.get('error') or body['code']).lower())

    def test_wrong_or_expired_code_uses_contextual_message(self):
        for code in ('invalid_verification_code', 'invalid_argument'):
            with self.subTest(code=code):
                self.assert_gateway_error('/verification/verify', {}, 400, {'error': code},
                                          '验证码不正确或已过期，请检查后重试，或重新获取。', code)

    def test_server_failure_does_not_look_like_wrong_code(self):
        self.assert_gateway_error('/verification/verify', {}, 503, {'error': 'internal'},
                                  '登录服务暂时不可用，请稍后重试。', 'internal')

    def test_invalid_argument_elsewhere_is_not_a_code_error(self):
        self.assert_gateway_error('/verification', {}, 400, {'error': 'invalid_argument'},
                                  '登录服务暂时不可用，请稍后重试。', 'invalid_argument')

    def test_account_without_password_can_use_email_code(self):
        self.assert_gateway_error('/signin', {'password': 'not-real'}, 400, {'error': 'password_not_set'},
                                  '此账号尚未设置密码，请使用邮箱验证码登录。', 'password_not_set')


class Vault:
    def __init__(self):
        self.values = {}

    def get_password(self, service, user):
        return self.values.get((service, user))

    def set_password(self, service, user, value):
        self.values[(service, user)] = value

    def delete_password(self, service, user):
        self.values.pop((service, user), None)


class Gateway:
    def __init__(self, existing=False, has_password=False):
        self.existing = existing
        self.has_password = has_password
        self.calls = []
        self.profile_fields = {}

    def request(self, method, path, payload=None, access_token=None):
        self.calls.append((method, path, payload, access_token))
        if path == '/verification':
            return {'verification_id': 'challenge', 'is_user': self.existing}
        if path == '/verification/verify':
            return {'verification_token': 'verified'}
        if path in ('/signin', '/signup', '/token'):
            return {'access_token': 'access', 'refresh_token': 'refresh-new'}
        if path == '/user/me':
            return {'sub': 'user-123', 'email': 'test@example.com', 'has_password': self.has_password, **self.profile_fields}
        if path == '/user/basic/edit':
            if 'nickname' in payload:
                self.profile_fields['name'] = payload['nickname']
            self.profile_fields['picture'] = payload['avatar_url']
            return {}
        if path == '/user/reauthenticate':
            return {}
        if path == '/user/password':
            self.has_password = True
            return {}
        if path == '/user/signout':
            return {}
        raise AssertionError(path)


class AccountTests(unittest.TestCase):
    def test_profile_update_is_read_by_a_new_device_and_bound_to_account(self):
        service, gateway, _ = self.make_service(existing=True)
        service.sign_in_with_password('test@example.com', 'not-real')
        profile = service.update_profile('user-123', ' 单词猎人 ', 'fox')
        self.assertEqual(profile['profile'], {'nickname': '单词猎人', 'avatar': 'fox'})
        update = next(call for call in gateway.calls if call[1] == '/user/basic/edit')
        self.assertEqual(update[0], 'POST')
        self.assertEqual(update[3], 'access')
        self.assertEqual(set(update[2]), {'nickname', 'avatar_url'})
        other_device = AccountService(gateway, Vault(), now=lambda: 1000)
        self.assertEqual(other_device.sign_in_with_password('test@example.com', 'not-real')['profile'], profile['profile'])
        with self.assertRaises(AccountError):
            service.update_profile('other', '不应保存', 'cat')
        with self.assertRaises(AccountError):
            service.update_profile('user-123', '不应保存', 'https://example.com/avatar')
        service.update_profile('user-123', '', '')
        self.assertEqual(other_device.refresh_profile()['profile'], {'nickname': '单词猎人', 'avatar': ''})

    def make_service(self, existing=False, has_password=False):
        gateway, vault = Gateway(existing, has_password), Vault()
        service = AccountService(gateway, vault, now=lambda: 1000)
        return service, gateway, vault

    def test_new_user_registers_and_stores_refresh_token(self):
        service, gateway, vault = self.make_service()
        self.assertEqual(service.send_code(' Test@Example.com ')['email'], 'test@example.com')
        self.assertEqual(service.complete('123456')['uid'], 'user-123')
        self.assertEqual(gateway.calls[2][1:3], ('/signup', {'verification_token': 'verified', 'email': 'test@example.com'}))
        self.assertEqual(vault.get_password(KEYRING_SERVICE, 'refresh_token'), 'refresh-new')

    def test_existing_user_signs_in(self):
        service, gateway, _ = self.make_service(existing=True)
        service.send_code('test@example.com')
        service.complete('123456')
        self.assertEqual(gateway.calls[2][1], '/signin')

    def test_refresh_restores_session(self):
        service, gateway, vault = self.make_service()
        vault.set_password(KEYRING_SERVICE, 'refresh_token', 'refresh-old')
        self.assertEqual(service.current_user()['email'], 'test@example.com')
        self.assertEqual(gateway.calls[0][2], {'grant_type': 'refresh_token', 'refresh_token': 'refresh-old'})

    def test_expired_access_token_refreshes(self):
        service, gateway, _ = self.make_service()
        clock = [1000]
        service.now = lambda: clock[0]
        service.send_code('test@example.com')
        service.complete('123456')
        self.assertEqual(service.current_user()['uid'], 'user-123')
        self.assertEqual(len([call for call in gateway.calls if call[1] == '/token']), 0)
        clock[0] = 10000
        self.assertEqual(service.current_user()['uid'], 'user-123')
        self.assertEqual(len([call for call in gateway.calls if call[1] == '/token']), 1)

    def test_invalid_input_and_cooldown(self):
        service, gateway, _ = self.make_service()
        with self.assertRaises(AccountError):
            service.send_code('invalid')
        self.assertEqual(gateway.calls, [])
        service.send_code('test@example.com')
        with self.assertRaises(AccountError):
            service.send_code('test@example.com')
        with self.assertRaises(AccountError):
            service.complete('12')

    def test_sign_out_clears_local_token(self):
        service, _, vault = self.make_service()
        service.send_code('test@example.com')
        service.complete('123456')
        service.sign_out()
        self.assertIsNone(service.current_user())
        self.assertIsNone(vault.get_password(KEYRING_SERVICE, 'refresh_token'))

    def test_first_password_setup_requires_email_reverification(self):
        service, gateway, _ = self.make_service()
        service.send_code('test@example.com')
        service.complete('123456')
        self.assertFalse(service.current_user()['has_password'])
        service.send_password_code()
        service.set_password('StrongPass1!', 'StrongPass1!', '654321')
        self.assertEqual(gateway.calls[-1][1], '/user/password')
        self.assertEqual(gateway.calls[-1][2], {
            'new_password': 'StrongPass1!', 'confirm_password': 'StrongPass1!',
            'verify_code': '654321'})
        self.assertTrue(service.current_user()['has_password'])

    def test_existing_password_change_requires_old_password(self):
        service, gateway, _ = self.make_service(has_password=True)
        service.send_code('test@example.com')
        service.complete('123456')
        service.send_password_code()
        with self.assertRaises(AccountError):
            service.set_password('NewStrong2!', 'NewStrong2!', '654321')
        service.set_password('NewStrong2!', 'NewStrong2!', '654321', 'OldStrong1!')
        self.assertEqual(gateway.calls[-1][2]['old_password'], 'OldStrong1!')

    def test_password_setup_rejects_weak_or_unverified_input(self):
        service, gateway, _ = self.make_service()
        with self.assertRaises(AccountError):
            service.send_password_code()
        service.send_code('test@example.com')
        service.complete('123456')
        with self.assertRaises(AccountError):
            service.set_password('StrongPass1!', 'StrongPass1!', '654321')
        service.send_password_code()
        for password, confirmation, code in (
            ('weak', 'weak', '654321'),
            ('StrongPass1!', 'different', '654321'),
            ('StrongPass1!', 'StrongPass1!', '12'),
        ):
            with self.assertRaises(AccountError):
                service.set_password(password, confirmation, code)
        self.assertFalse(any(call[1] == '/user/password' for call in gateway.calls))

    def test_password_login_stores_session(self):
        service, gateway, vault = self.make_service(has_password=True)
        user = service.sign_in_with_password(' Test@Example.com ', 'StrongPass1!')
        self.assertEqual(user['uid'], 'user-123')
        self.assertEqual(gateway.calls[0][1:3], ('/signin', {
            'username': 'test@example.com', 'password': 'StrongPass1!'}))
        self.assertEqual(vault.get_password(KEYRING_SERVICE, 'refresh_token'), 'refresh-new')


if __name__ == '__main__':
    unittest.main()
