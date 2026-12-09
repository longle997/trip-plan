import os
import unittest
from unittest.mock import patch

from backend.app.main import _database_target_kind, _failure_kind, prevent_caching


class ErrorDiagnosticsTests(unittest.IsolatedAsyncioTestCase):
    async def test_logs_categories_without_exception_or_database_secrets(self):
        async def fail(_request):
            raise RuntimeError('password authentication failed secret-password')

        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://user:private-value@localhost/db'}):
            with self.assertLogs('backend.app.main', level='ERROR') as logs:
                response = await prevent_caching(None, fail)
        self.assertEqual(response.status_code, 500)
        self.assertIn('database-authentication', logs.output[0])
        self.assertIn('loopback', logs.output[0])
        self.assertNotIn('private-value', logs.output[0])
        self.assertNotIn('secret-password', logs.output[0])

    def test_classifies_safe_target_types(self):
        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://u:p@db.test.supabase.co/db'}):
            self.assertEqual(_database_target_kind(), 'supabase-direct')
        self.assertEqual(_failure_kind(Exception('network is unreachable')), 'database-network')


if __name__ == '__main__':
    unittest.main()
