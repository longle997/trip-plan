import unittest
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit
import httpx
from backend.app import journey
from backend.app.main import app


class JourneyClientTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        journey.clear_cache()
        self.calls = []
        self.places = {
            'Asakusa, Tokyo': {'name': 'Asakusa', 'latitude': 35.7148, 'longitude': 139.7967},
            'Shibuya': {'name': 'Shibuya', 'latitude': 35.6619, 'longitude': 139.7041},
            'Harajuku': {'name': 'Harajuku', 'latitude': 35.6702, 'longitude': 139.7027},
            'Shinjuku': {'name': 'Shinjuku', 'latitude': 35.6938, 'longitude': 139.7034},
        }

        def handler(request):
            self.calls.append(str(request.url))
            if request.url.host == 'nominatim.openstreetmap.org':
                name = request.url.params.get('q')
                if name in ('missing-place',):
                    return httpx.Response(200, json=[])
                if name == 'broken-geo':
                    return httpx.Response(500)
                found = self.places.get(name)
                if found:
                    return httpx.Response(200, json=[{'lat': found['latitude'], 'lon': found['longitude']}])
                return httpx.Response(200, json=[])
            return httpx.Response(404)

        self.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        app.state.weather_client = self.http
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')

    async def asyncTearDown(self):
        await self.client.aclose()
        await self.http.aclose()
        journey.clear_cache()
        if hasattr(app.state, 'weather_client'):
            del app.state.weather_client

    async def test_sums_hotel_round_trip_legs(self):
        result = await self.client.get('/journey', params=[
            ('stop', 'Asakusa, Tokyo'),
            ('stop', 'Shibuya'),
            ('stop', 'Harajuku'),
            ('stop', 'Asakusa, Tokyo'),
        ])
        self.assertEqual(result.status_code, 200)
        km = result.json()['km']
        self.assertIsInstance(km, float)
        self.assertGreater(km, 15)
        self.assertLess(km, 22)
        self.assertTrue(all('nominatim.openstreetmap.org' in url for url in self.calls))
        self.assertFalse(any('open-meteo' in url for url in self.calls))
        names = [parse_qs(urlsplit(url).query).get('q', [''])[0] for url in self.calls]
        self.assertEqual(names, ['Asakusa, Tokyo', 'Shibuya', 'Harajuku'])

    async def test_skips_unmeasurable_legs_and_hides_when_nothing_remains(self):
        partial = await self.client.get('/journey', params=[
            ('stop', 'Asakusa, Tokyo'),
            ('stop', 'Shibuya'),
            ('stop', 'missing-place'),
            ('stop', 'Harajuku'),
            ('stop', 'Asakusa, Tokyo'),
        ])
        self.assertGreater(partial.json()['km'], 0)
        journey.clear_cache()
        missing = await self.client.get('/journey', params=[('stop', 'missing-place'), ('stop', 'broken-geo')])
        self.assertEqual(missing.json(), {'km': None})
        journey.clear_cache()
        empty = await self.client.get('/journey', params=[('stop', 'Shibuya')])
        self.assertEqual(empty.json(), {'km': None})

    async def test_timeout_and_cache_do_not_break_the_schedule(self):
        async def boom(*_args, **_kwargs):
            raise httpx.ConnectTimeout('not reachable')
        with patch.object(self.http, 'get', side_effect=boom):
            result = await self.client.get('/journey', params=[('stop', 'Shibuya'), ('stop', 'Harajuku')])
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), {'km': None})
        journey.clear_cache()
        await self.client.get('/journey', params=[('stop', 'Shibuya'), ('stop', 'Harajuku')])
        first = len(self.calls)
        await self.client.get('/journey', params=[('stop', 'Shibuya'), ('stop', 'Harajuku')])
        self.assertEqual(len(self.calls), first)

    def test_haversine_is_straight_line_kilometers(self):
        self.assertAlmostEqual(journey.haversine_km(0, 0, 0, 1), 111.195, places=2)


if __name__ == '__main__':
    unittest.main()
