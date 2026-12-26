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
        self.legs = None

        def handler(request):
            self.calls.append(str(request.url))
            if request.url.host == 'routing.openstreetmap.de':
                if self.status != 200:
                    return httpx.Response(self.status, json={'code': 'TooManyRequests'})
                path = request.url.path
                distance = self.distance
                if '/routed-bike/' in path:
                    distance = self.distance + 2000
                elif '/routed-foot/' in path:
                    distance = self.distance - 1600
                route = {'distance': distance}
                if self.legs is not None:
                    route['legs'] = [{'distance': value} for value in self.legs]
                return httpx.Response(200, json={'code': 'Ok', 'routes': [route]})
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
        self.assertEqual(result.json()['km'], 18.4)
        self.assertEqual(result.json()['metres'], 18400)
        self.assertTrue(all('routing.openstreetmap.de' in url for url in self.calls))
        self.assertFalse(any('nominatim' in url for url in self.calls))
        self.assertFalse(any('router.project-osrm.org' in url for url in self.calls))
        self.assertIn('/routed-car/route/v1/driving/', self.calls[0])
        self.assertIn('108.44,11.94', self.calls[0])
        self.assertNotIn('nominatim', self.calls[0])

    async def test_osrm_profile_bike_and_foot_and_unknown_defaults_driving(self):
        pins = [('pin', '11.94,108.44'), ('pin', '11.95,108.45')]
        driving = await self.client.get('/journey', params=[*pins, ('profile', 'driving')])
        self.assertEqual(driving.json()['km'], 18.4)
        self.assertIn('/routed-car/', self.calls[-1])
        bike = await self.client.get('/journey', params=[*pins, ('profile', 'bike')])
        self.assertEqual(bike.json()['km'], 20.4)
        self.assertIn('/routed-bike/', self.calls[-1])
        self.assertIn('108.44,11.94', self.calls[-1])
        foot = await self.client.get('/journey', params=[*pins, ('profile', 'foot')])
        self.assertEqual(foot.json()['km'], 16.8)
        self.assertIn('/routed-foot/', self.calls[-1])
        self.assertNotEqual(driving.json()['km'], bike.json()['km'])
        self.assertNotEqual(bike.json()['km'], foot.json()['km'])
        before_unknown = len(self.calls)
        unknown = await self.client.get('/journey', params=[*pins, ('profile', 'transit')])
        self.assertEqual(unknown.json()['km'], 18.4)
        self.assertEqual(len(self.calls), before_unknown)
        self.assertTrue(any('/routed-car/' in url for url in self.calls))

    async def test_profile_cache_is_separate(self):
        pins = [('pin', '11.94,108.44'), ('pin', '11.95,108.45')]
        await self.client.get('/journey', params=[*pins, ('profile', 'driving')])
        first = len(self.calls)
        await self.client.get('/journey', params=[*pins, ('profile', 'driving')])
        self.assertEqual(len(self.calls), first)
        await self.client.get('/journey', params=[*pins, ('profile', 'bike')])
        self.assertEqual(len(self.calls), first + 1)
        self.assertIn('/routed-bike/', self.calls[-1])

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

    async def test_osrm_rejects_unpartitioned_lists_over_max_pins(self):
        pins = [('pin', f'11.{i},108.44') for i in range(41)]
        oversized = await self.client.get('/journey', params=pins)
        self.assertEqual(oversized.json(), {'km': None})
        self.assertEqual(self.calls, [])

    async def test_osrm_legs_are_optional_and_km_stays_compatible(self):
        self.distance = 3000
        self.legs = [1000, 2000]
        result = await self.client.get('/journey', params=[
            ('pin', '11.94,108.44'),
            ('pin', '11.95,108.45'),
            ('pin', '11.96,108.46'),
        ])
        self.assertEqual(result.json()['km'], 3.0)
        self.assertEqual(result.json()['metres'], 3000)
        self.assertEqual(result.json()['legs'], [1000.0, 2000.0])


if __name__ == '__main__':
    unittest.main()
