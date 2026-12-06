import unittest
from unittest.mock import patch
from uuid import UUID
import httpx
from backend.app.main import app, current_user
from backend.app.store import Forbidden, RevisionConflict, TripNotFound, UnsupportedTripContent

USER = UUID('00000000-0000-0000-0000-000000000001')
TRIP = UUID('10000000-0000-0000-0000-000000000001')

class FakeStore:
    def __init__(self): self.calls = []; self.error = None; self._connect = lambda: None
    def call(self, method, *args):
        self.calls.append((method, args))
        if self.error: raise self.error()
        return {'trip': {'id': str(TRIP)}, 'role': 'owner'}
    def create_trip(self, *args): return self.call('create', *args)
    def get_trip(self, *args): return self.call('get', *args)
    def rotate_share(self, *args): return self.call('rotate', *args)
    def delete_trip(self, *args): return self.call('delete', *args)

class ApiTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        self.activation = patch("backend.app.main.activate_pending", return_value=False)
        self.activation.start()
        self.db = FakeStore()
        app.state.store = self.db
        app.dependency_overrides[current_user] = lambda: USER
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test")
    async def asyncTearDown(self):
        await self.client.aclose()
        self.activation.stop()
        app.dependency_overrides.clear()
        del app.state.store
    async def test_create_validates_and_passes_date(self):
        result = await self.client.post('/trips', json={'title': '  Đà Lạt ', 'mode': 'parts', 'date': '2026-12-30'})
        self.assertEqual(result.status_code, 201)
        self.assertEqual(result.headers.get('cache-control'), 'no-store')
        self.assertEqual(self.db.calls[-1], ('create', (USER, 'Đà Lạt', 'parts', '2026-12-30')))
        self.assertEqual((await self.client.post('/trips', json={'title': '  ', 'mode': 'parts'})).status_code, 422)
        self.assertEqual((await self.client.post('/trips', json={'title': 'Trip', 'mode': 'bad'})).status_code, 422)
    async def test_view_key_and_stale_revision(self):
        app.dependency_overrides[current_user] = lambda: None
        self.assertEqual((await self.client.get(f'/trips/{TRIP}', headers={'X-Trip-View-Key':'secret'})).status_code, 200)
        self.assertEqual(self.db.calls[-1], ('get', (TRIP, None, 'secret')))
        self.assertEqual((await self.client.post(f'/trips/{TRIP}/share/rotate', headers={'If-Match':'"1"'})).status_code, 401)
        app.dependency_overrides[current_user] = lambda: USER
        self.assertEqual((await self.client.delete(f'/trips/{TRIP}')).status_code, 428)
        self.assertEqual((await self.client.delete(f'/trips/{TRIP}', headers={'If-Match':'1'})).status_code, 400)
        self.db.error = RevisionConflict
        self.assertEqual((await self.client.delete(f'/trips/{TRIP}', headers={'If-Match':'"1"'})).status_code, 409)
    async def test_domain_errors_are_sanitized(self):
        for error, status in [(TripNotFound,404), (Forbidden,403), (UnsupportedTripContent,501)]:
            self.db.error=error
            response=await self.client.get(f'/trips/{TRIP}')
            self.assertEqual(response.status_code,status)
            self.assertEqual(response.headers.get('cache-control'), 'no-store')
            self.assertNotIn('secret',response.text)

if __name__ == '__main__': unittest.main()
