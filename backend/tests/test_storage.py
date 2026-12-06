import io
import unittest
from contextlib import nullcontext
from unittest.mock import patch
from uuid import UUID

import httpx
from PIL import Image
from backend.app.storage import InvalidUpload, StorageService, StorageUnavailable, MAX_IMAGE_BYTES
from backend.app.store import TripNotFound

TRIP = UUID('10000000-0000-0000-0000-000000000001')
USER = UUID('20000000-0000-0000-0000-000000000001')

class Cursor:
    def __init__(self, db): self.db = db; self.result = None
    def __enter__(self): return self
    def __exit__(self, *args): pass
    def execute(self, sql, params=()):
        self.db.queries.append((sql, params))
        if sql.startswith('SELECT EXISTS'): self.result = (self.db.attached if 'trip_plan.trip_covers' in sql else False,)
        elif sql.startswith('SELECT id, object_key'): self.result = (1, 'queued-key')
        elif sql.startswith('SELECT original_name'): self.result = ('photo.png',)
        elif sql.startswith('SELECT object_key,mime_type'): self.result = ('key', 'image/png', len(self.db.image))
    def fetchone(self): return self.result
class Connection:
    def __init__(self, db): self.db = db
    def close(self): pass
    def transaction(self): return nullcontext()
    def cursor(self): return Cursor(self.db)
class Db:
    def __init__(self):
        self.queries = []
        self.attached = False
        f=io.BytesIO(); Image.new('RGB', (2,2), 'red').save(f, format='PNG'); self.image=f.getvalue()
    def connect(self): return Connection(self)

class StorageTests(unittest.TestCase):
    def setUp(self):
        self.db=Db(); self.events=[]; self.status=200
        def handler(request):
            self.events.append(request)
            if request.method == 'GET': return httpx.Response(self.status, content=self.db.image)
            return httpx.Response(self.status)
        self.client=httpx.Client(transport=httpx.MockTransport(handler))
        self.service=StorageService(self.db.connect,self.client, supabase_url='http://localhost:54321',service_key='secret-server-key',bucket='images',api_url='http://localhost:8000',ticket_secret=b'x'*32,clock=lambda:1000)
        self.patch=patch('backend.app.storage.TripStore._locked_trip',return_value=((USER,'T','parts',1),'editor'))
        self.patch.start()
    def tearDown(self): self.patch.stop(); self.client.close()
    def issue(self): return self.service.initialize(TRIP,USER,'photo.png','image/png',len(self.db.image))
    def test_ticket_upload_and_authenticated_proxy(self):
        result=self.issue(); asset=UUID(result['id']); ticket=result['headers']['X-Trip-Upload-Ticket']
        self.assertNotIn(ticket,result['url']); self.assertNotIn('secret-server-key',str(result))
        self.assertEqual(self.service.upload(TRIP,asset,ticket,self.db.image), {'id':str(asset)})
        self.assertEqual(self.events[0].headers['authorization'], 'Bearer secret-server-key')
        self.assertTrue(any(sql.startswith('INSERT INTO trip_plan.assets') for sql,_ in self.db.queries))
        self.assertEqual(self.service.complete(TRIP,asset,USER)['url'], f'/trips/{TRIP}/assets/{asset}')
        self.assertEqual(self.service.read(TRIP,asset,USER), (self.db.image, 'image/png'))
        self.assertIn('/storage/v1/object/authenticated/images/', str(self.events[-1].url))
    def test_supabase_secret_key_uses_apikey_only_and_legacy_key_keeps_bearer(self):
        self.assertEqual(self.service._headers(), {'apikey': 'secret-server-key', 'Authorization': 'Bearer secret-server-key'})
        self.service._key = 'sb_secret_example'
        self.assertEqual(self.service._headers(), {'apikey': 'sb_secret_example'})
        result=self.issue(); asset=UUID(result['id'])
        self.service.upload(TRIP,asset,result['headers']['X-Trip-Upload-Ticket'],self.db.image)
        self.service.read(TRIP,asset,USER)
        self.service.cleanup_next()
        for request in self.events:
            self.assertEqual(request.headers.get('apikey'), 'sb_secret_example')
            self.assertNotIn('authorization', request.headers)

    def test_bad_ticket_image_and_expiry_never_contact_storage(self):
        result=self.issue(); asset=UUID(result['id']); ticket=result['headers']['X-Trip-Upload-Ticket']
        for invalid in [ticket+'x', '', 'bad.ticket']:
            with self.assertRaises(InvalidUpload): self.service.upload(TRIP,asset,invalid,self.db.image)
        with self.assertRaises(InvalidUpload): self.service.upload(TRIP,asset,ticket,b'not-a-valid-image')
        self.service._clock=lambda:1301
        with self.assertRaises(InvalidUpload): self.service.upload(TRIP,asset,ticket,self.db.image)
        self.assertEqual(self.events,[])
    def test_size_type_filename_and_cross_trip_are_rejected(self):
        for name,mime,size in [('name','image/svg+xml',1),('name','image/png',MAX_IMAGE_BYTES+1),('\n','image/png',1)]:
            with self.assertRaises(InvalidUpload): self.service.initialize(TRIP,USER,name,mime,size)
        result=self.issue()
        with self.assertRaises(InvalidUpload): self.service.upload(UUID(int=99),UUID(result['id']),result['headers']['X-Trip-Upload-Ticket'],self.db.image)
        self.assertEqual(self.events,[])
    def test_revoked_access_does_not_reach_object_storage(self):
        result=self.issue()
        with patch('backend.app.storage.TripStore._locked_trip', side_effect=TripNotFound()):
            with self.assertRaises(TripNotFound): self.service.upload(TRIP,UUID(result['id']),result['headers']['X-Trip-Upload-Ticket'],self.db.image)
            with self.assertRaises(TripNotFound): self.service.read(TRIP,UUID(result['id']),None,'bad')
        self.assertEqual(self.events,[])
    def test_viewer_cannot_read_unattached_upload(self):
        result=self.issue()
        with patch('backend.app.storage.TripStore._locked_trip', return_value=((USER, 'T', 'parts', 1), 'viewer')):
            with self.assertRaises(TripNotFound): self.service.read(TRIP,UUID(result['id']),None,'valid-view-token')
        self.assertEqual(self.events,[])

    def test_viewer_can_read_attached_asset_and_expiry_rechecked_under_lock(self):
        result=self.issue(); asset=UUID(result['id'])
        self.db.attached=True
        with patch('backend.app.storage.TripStore._locked_trip', return_value=((USER, 'T', 'parts', 1), 'viewer')):
            self.assertEqual(self.service.read(TRIP,asset,None,'valid-view-token'), (self.db.image,'image/png'))
        self.events.clear()
        def elapsed(*args, **kwargs):
            self.service._clock=lambda:1301
            return ((USER, 'T', 'parts', 1), 'editor')
        with patch('backend.app.storage.TripStore._locked_trip', side_effect=elapsed):
            with self.assertRaises(InvalidUpload): self.service.upload(TRIP,asset,result['headers']['X-Trip-Upload-Ticket'],self.db.image)
        self.assertEqual(self.events,[])

    def test_cleanup_retry_and_success(self):
        self.status=500
        self.assertFalse(self.service.cleanup_next())
        self.assertTrue(any(sql.startswith('UPDATE trip_plan.storage_cleanup_queue') for sql,_ in self.db.queries))
        self.status=200
        self.assertTrue(self.service.cleanup_next())
        self.assertTrue(any(sql.startswith('DELETE FROM trip_plan.storage_cleanup_queue') for sql,_ in self.db.queries))

    def test_failed_upload_enqueues_cleanup(self):
        result=self.issue(); self.status=500
        with self.assertRaises(StorageUnavailable): self.service.upload(TRIP,UUID(result['id']),result['headers']['X-Trip-Upload-Ticket'],self.db.image)
        self.assertTrue(any(sql.startswith('INSERT INTO trip_plan.storage_cleanup_queue') for sql,_ in self.db.queries))

if __name__ == '__main__': unittest.main()
