import unittest
import httpx
from backend.app import places
from backend.app.main import app


class PlaceSearchTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        places.clear_cache()
        places.MIN_INTERVAL_SECONDS = 0
        self.calls = []

        def handler(request):
            self.calls.append(str(request.url))
            if request.url.host == 'nominatim.openstreetmap.org':
                query = request.url.params.get('q')
                if query == 'missing, Đà Lạt':
                    return httpx.Response(200, json=[])
                if 'Thé Villa' in (query or ''):
                    return httpx.Response(200, json=[{
                        'display_name': 'Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam',
                        'lat': '11.9416',
                        'lon': '108.4383',
                    }, {
                        'display_name': 'Other, Jamaica',
                        'lat': '18.1',
                        'lon': '-76.8',
                    }])
                return httpx.Response(200, json=[])
            return httpx.Response(404)

        self.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        app.state.weather_client = self.http
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')

    async def asyncTearDown(self):
        await self.client.aclose()
        await self.http.aclose()
        places.clear_cache()
        places.MIN_INTERVAL_SECONDS = 1.0
        if hasattr(app.state, 'weather_client'):
            del app.state.weather_client

    async def test_city_bias_and_limit(self):
        result = await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt'})
        self.assertEqual(result.status_code, 200)
        body = result.json()
        self.assertEqual(len(body), 2)
        self.assertEqual(body[0]['name'], 'Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam')
        self.assertEqual(body[0]['lat'], 11.9416)
        self.assertIn('maps/search/?api=1&query=', body[0]['map'])
        self.assertIn('Th%C3%A9%20Villa', body[0]['map'])
        self.assertNotIn('11.9416,108.4383', body[0]['map'])
        self.assertIn('nominatim.openstreetmap.org', self.calls[0])
        self.assertIn('q=', self.calls[0])
        first = len(self.calls)
        await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt'})
        self.assertEqual(len(self.calls), first)

    async def test_empty_query_hides_suggestions(self):
        empty = await self.client.get('/places', params={'q': 'x'})
        self.assertEqual(empty.json(), [])
        self.assertEqual(self.calls, [])
