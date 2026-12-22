import unittest
from unittest.mock import patch
import httpx
from backend.app import journey
from backend.app.main import app


class JourneyClientTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        journey.clear_cache()
        journey.MIN_INTERVAL_SECONDS = 0
        self.calls = []
        self.distance = 18400
        self.status = 200

        def handler(request):
            self.calls.append(str(request.url))
            if request.url.host == 'router.project-osrm.org':
                if self.status != 200:
                    return httpx.Response(self.status, json={'code': 'TooManyRequests'})
                return httpx.Response(200, json={'code': 'Ok', 'routes': [{'distance': self.distance}]})
            return httpx.Response(404)

        self.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        app.state.weather_client = self.http
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')

    async def asyncTearDown(self):
        await self.client.aclose()
        await self.http.aclose()
        journey.clear_cache()
        journey.MIN_INTERVAL_SECONDS = 1.0
        if hasattr(app.state, 'weather_client'):
            del app.state.weather_client

    async def test_osrm_driving_km_from_pins(self):
        result = await self.client.get('/journey', params=[
            ('pin', '11.94,108.44'),
            ('pin', '11.9416,108.4383'),
            ('pin', '11.947,108.442'),
            ('pin', '11.94,108.44'),
        ])
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json(), {'km': 18.4})
        self.assertTrue(all('router.project-osrm.org' in url for url in self.calls))
        self.assertFalse(any('nominatim' in url for url in self.calls))
        self.assertIn('/route/v1/driving/', self.calls[0])
        self.assertIn('108.44,11.94', self.calls[0])

    async def test_name_stops_never_geocode_and_hide_km(self):
        named = await self.client.get('/journey', params=[('stop', 'Thé Villa'), ('stop', 'Jamaica')])
        self.assertEqual(named.json(), {'km': None})
        self.assertEqual(self.calls, [])
        one = await self.client.get('/journey', params=[('pin', '11.94,108.44')])
        self.assertEqual(one.json(), {'km': None})

    async def test_osrm_failure_hides_km_and_success_is_cached(self):
        self.status = 429
        limited = await self.client.get('/journey', params=[('pin', '11.94,108.44'), ('pin', '11.95,108.45')])
        self.assertEqual(limited.json(), {'km': None})
        journey.clear_cache()
        self.status = 200
        async def boom(*_args, **_kwargs):
            raise httpx.ConnectTimeout('not reachable')
        with patch.object(self.http, 'get', side_effect=boom):
            timeout = await self.client.get('/journey', params=[('pin', '11.94,108.44'), ('pin', '11.95,108.45')])
        self.assertEqual(timeout.json(), {'km': None})
        journey.clear_cache()
        await self.client.get('/journey', params=[('pin', '11.94,108.44'), ('pin', '11.95,108.45')])
        first = len(self.calls)
        await self.client.get('/journey', params=[('pin', '11.94,108.44'), ('pin', '11.95,108.45')])
        self.assertEqual(len(self.calls), first)


if __name__ == '__main__':
    unittest.main()
