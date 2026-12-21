import unittest
from datetime import date, timedelta
from unittest.mock import patch
import httpx
from backend.app import weather
from backend.app.main import app


class WeatherClientTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        weather.clear_cache()
        self.calls = []

        def handler(request):
            self.calls.append(str(request.url))
            host = request.url.host
            if host == 'geocoding-api.open-meteo.com':
                name = request.url.params.get('name')
                if name == 'missing-place':
                    return httpx.Response(200, json={'results': []})
                if name == 'broken-geo':
                    return httpx.Response(500)
                return httpx.Response(200, json={'results': [{'name': 'Shibuya', 'latitude': 35.6619, 'longitude': 139.7041}]})
            if host in ('api.open-meteo.com', 'historical-forecast-api.open-meteo.com', 'archive-api.open-meteo.com'):
                return httpx.Response(200, json={
                    'hourly': {
                        'time': ['2026-07-18T10:00', '2026-07-18T14:00', '2026-07-18T19:00'],
                        'temperature_2m': [26.4, 29.1, 22.0],
                        'weather_code': [61, 0, 2],
                        'precipitation_probability': [20, 5, 10],
                    }
                })
            return httpx.Response(404)

        self.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        app.state.weather_client = self.http
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')

    async def asyncTearDown(self):
        await self.client.aclose()
        await self.http.aclose()
        weather.clear_cache()
        if hasattr(app.state, 'weather_client'):
            del app.state.weather_client

    async def test_hourly_forecast_is_geocoded_and_labelled_in_vietnamese(self):
        result = await self.client.get('/weather', params={'date': '2026-07-18', 'location': 'Shibuya'})
        self.assertEqual(result.status_code, 200)
        body = result.json()
        self.assertEqual(body['place'], 'Shibuya')
        self.assertEqual(body['hours'][0]['hour'], '10:00')
        self.assertEqual(body['hours'][0]['temperatureC'], 26)
        self.assertEqual(body['hours'][0]['label'], 'Mưa')
        self.assertEqual(body['hours'][0]['icon'], 'cloud')
        self.assertEqual(body['hours'][0]['summary'], '26°C · Mưa 20%')
        self.assertEqual(body['hours'][1]['icon'], 'sun')
        self.assertEqual(body['hours'][1]['summary'], '29°C · Nắng')
        self.assertTrue(all('open-meteo.com' in url for url in self.calls))
        self.assertFalse(any('accuweather' in url.lower() for url in self.calls))

    async def test_past_dates_use_historical_forecast(self):
        past = (date.today() - timedelta(days=10)).isoformat()
        await self.client.get('/weather', params={'date': past, 'location': 'Shibuya'})
        self.assertTrue(any('historical-forecast-api.open-meteo.com' in url for url in self.calls))

    async def test_fail_closed_when_geocode_or_upstream_fails(self):
        missing = await self.client.get('/weather', params={'date': '2026-07-18', 'location': 'missing-place'})
        self.assertEqual(missing.json(), {'place': 'missing-place', 'date': '2026-07-18', 'hours': []})
        weather.clear_cache()
        broken = await self.client.get('/weather', params={'date': '2026-07-18', 'location': 'broken-geo'})
        self.assertEqual(broken.json()['hours'], [])
        weather.clear_cache()
        invalid = await self.client.get('/weather', params={'date': 'not-a-date', 'location': 'Shibuya'})
        self.assertEqual(invalid.json()['hours'], [])
        empty = await self.client.get('/weather', params={'date': '2026-07-18', 'location': 'x'})
        self.assertEqual(empty.json()['hours'], [])

    async def test_timeout_and_cache_do_not_break_the_schedule(self):
        async def boom(*_args, **_kwargs):
            raise httpx.ConnectTimeout('not reachable')
        with patch.object(self.http, 'get', side_effect=boom):
            result = await self.client.get('/weather', params={'date': '2026-07-18', 'location': 'Shibuya'})
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()['hours'], [])
        weather.clear_cache()
        await self.client.get('/weather', params={'date': '2026-07-18', 'location': 'Shibuya'})
        first = len(self.calls)
        await self.client.get('/weather', params={'date': '2026-07-18', 'location': 'Shibuya'})
        self.assertEqual(len(self.calls), first)

    async def test_no_store_cache_header(self):
        result = await self.client.get('/weather', params={'date': '2026-07-18', 'location': 'Shibuya'})
        self.assertEqual(result.headers.get('cache-control'), 'no-store')


if __name__ == '__main__':
    unittest.main()
