import os
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, quote, urlparse

import httpx

from backend.app import places
from backend.app.main import app

ROOT = Path(__file__).resolve().parents[1]


def _json(lat, lon, name):
    return {'display_name': name, 'lat': str(lat), 'lon': str(lon)}


class PlaceSearchTests(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self):
        places.clear_cache()
        places.MIN_INTERVAL_SECONDS = 0
        self.calls = []
        self.env = {
            'VIETMAP_ENABLED': 'false',
            'VIETMAP_API_KEY': '',
        }

        def handler(request):
            self.calls.append(str(request.url))
            host = request.url.host
            if host == 'geocoding-api.open-meteo.com':
                name = request.url.params.get('name') or ''
                if 'Đà Lạt' in name or 'Da Lat' in name:
                    return httpx.Response(200, json={'results': [{
                        'latitude': 11.9404, 'longitude': 108.4583, 'country_code': 'VN', 'name': 'Đà Lạt',
                    }]})
                if 'Tokyo' in name:
                    return httpx.Response(200, json={'results': [{
                        'latitude': 35.6762, 'longitude': 139.6503, 'country_code': 'JP', 'name': 'Tokyo',
                    }]})
                return httpx.Response(200, json={'results': []})
            if host == 'maps.vietmap.vn':
                if request.url.path.endswith('/autocomplete/v4'):
                    text = request.url.params.get('text') or ''
                    self.assertEqual(request.url.params.get('display_type'), '5')
                    self.assertTrue(request.url.params.get('apikey'))
                    if 'missing' in text.lower():
                        return httpx.Response(200, json=[])
                    if text.lower().startswith('puppy farm') and 'đà lạt' not in text.casefold() and 'da lat' not in text.casefold():
                        return httpx.Response(200, json=[{
                            'ref_id': 'auto:puppy-vinhlong',
                            'name': 'Puppy Farm',
                            'address': 'Vĩnh Long, Việt Nam',
                            'display': 'Puppy Farm, Vĩnh Long',
                            'distance': 900,
                        }])
                    if 'Puppy Farm' in text:
                        return httpx.Response(200, json=[{
                            'ref_id': 'auto:puppy-dalat',
                            'name': 'Puppy Farm',
                            'address': 'Đà Lạt, Lâm Đồng',
                            'display': 'Puppy Farm, Đà Lạt, Lâm Đồng',
                            'distance': 4.2,
                        }])
                    if 'Thác Datanla' in text:
                        return httpx.Response(200, json=[{
                            'ref_id': 'auto:datanla-park',
                            'name': 'Bãi đỗ xe Thác Datanla',
                            'address': 'Đà Lạt, Lâm Đồng',
                            'display': 'Bãi đỗ xe Thác Datanla, Đà Lạt',
                        }, {
                            'ref_id': 'auto:datanla-falls',
                            'name': 'Thác Datanla',
                            'address': 'Đà Lạt, Lâm Đồng',
                            'display': 'Thác Datanla, Đà Lạt',
                        }])
                    if request.url.params.get('apikey') == 'quota':
                        return httpx.Response(429, text='limited')
                    return httpx.Response(200, json=[{
                        'ref_id': 'auto:the-villa',
                        'name': 'Thé Villa',
                        'address': 'Đà Lạt, Lâm Đồng',
                        'display': 'Thé Villa, Đà Lạt, Lâm Đồng',
                        'distance': 1.1,
                    }])
                if request.url.path.endswith('/place/v4'):
                    ref = request.url.params.get('refid') or ''
                    if ref == 'auto:the-villa':
                        return httpx.Response(200, json={
                            'name': 'Thé Villa',
                            'display': 'Thé Villa, Đà Lạt',
                            'address': 'Đà Lạt',
                            'lat': 11.9416,
                            'lng': 108.4383,
                        })
                    return httpx.Response(404)
                return httpx.Response(404)
            if host == 'nominatim.openstreetmap.org':
                query = request.url.params.get('q') or ''
                self.assertEqual(request.url.params.get('addressdetails'), '1')
                self.assertIsNone(request.url.params.get('countrycodes'))
                self.assertIsNone(request.url.params.get('viewbox'))
                self.assertIsNone(request.url.params.get('bounded'))
                if query == 'missing, Đà Lạt':
                    return httpx.Response(200, json=[])
                if query == 'sakura house, Tokyo & Kyoto':
                    return httpx.Response(200, json=[])
                if query in {'sakura house, Tokyo', 'sakura house Tokyo', 'Sakura House Tokyo'}:
                    return httpx.Response(200, json=[_json(35.703425, 139.7089058, 'SAKURA HOUSE, Shinjuku, Tokyo, Japan')])
                if query == 'sakura house':
                    return httpx.Response(200, json=[
                        _json(35.703425, 139.7089058, 'SAKURA HOUSE, Shinjuku, Tokyo, Japan'),
                        _json(-37.86915, 145.243127, 'Sakura House, Melbourne, Australia'),
                    ])
                if 'Thé Villa' in query:
                    if 'Đà Lạt' in query or 'Da Lat' in query:
                        return httpx.Response(200, json=[_json(11.9416, 108.4383, 'Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam')])
                    return httpx.Response(200, json=[_json(18.2528895, -76.8605232, 'The Villa, Saint Mary, Jamaica')])
                if query.startswith('Shibuya'):
                    return httpx.Response(200, json=[_json(35.6637109, 139.6976941, 'Shibuya, Tokyo, Japan')])
                return httpx.Response(200, json=[])
            return httpx.Response(404)

        self.http = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        app.state.weather_client = self.http
        self.client = httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url='http://test')
        self._env_patch = patch.dict(os.environ, self.env, clear=False)
        self._env_patch.start()

    async def asyncTearDown(self):
        self._env_patch.stop()
        await self.client.aclose()
        await self.http.aclose()
        places.clear_cache()
        places.MIN_INTERVAL_SECONDS = 1.0
        if hasattr(app.state, 'weather_client'):
            del app.state.weather_client

    def _vietmap_hosts(self):
        return [url for url in self.calls if 'maps.vietmap.vn' in url]

    def _nominatim_hosts(self):
        return [url for url in self.calls if 'nominatim.openstreetmap.org' in url]

    async def test_city_bias_and_limit(self):
        result = await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt'})
        self.assertEqual(result.status_code, 200)
        body = result.json()
        rows = body['suggestions']
        self.assertGreaterEqual(len(rows), 1)
        self.assertLessEqual(len(rows), 5)
        self.assertEqual(rows[0]['name'], 'Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam')
        self.assertEqual(rows[0]['lat'], 11.9416)
        self.assertIn('maps/search/?api=1&query=', rows[0]['map'])
        self.assertIn('Th%C3%A9%20Villa', rows[0]['map'])
        self.assertNotIn('11.9416,108.4383', rows[0]['map'])
        self.assertTrue(self._nominatim_hosts())
        self.assertFalse(self._vietmap_hosts())
        first = len(self.calls)
        await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt'})
        self.assertEqual(len(self.calls), first)

    def test_maps_query_uniquely_identifies_pick_not_amenity_list(self):
        cafe = places._pin_map(
            35.7099582,
            139.5070495,
            'Cafe, 武蔵野の道, Sakuracho 3, Sakuracho, Koganei, Tokyo, 184-0005, Nhật Bản',
        )
        self.assertEqual(
            cafe,
            'https://www.google.com/maps/search/?api=1&query='
            + quote('Sakuracho 3, Sakuracho, Koganei, Tokyo, 184-0005, Japan'),
        )
        self.assertNotIn('Cafe', cafe)
        self.assertNotIn('35.7099582,139.5070495', cafe)
        villa = places._pin_map(11.9416, 108.4383, 'Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam')
        self.assertIn('Th%C3%A9%20Villa', villa)
        self.assertIn('Vietnam', villa)
        self.assertNotIn('11.9416,108.4383', villa)

    async def test_compound_trip_title_does_not_empty_sakura_house(self):
        result = await self.client.get('/places', params={'q': 'sakura house', 'city': 'Tokyo & Kyoto'})
        body = result.json()['suggestions']
        self.assertEqual(body[0]['name'], 'SAKURA HOUSE, Shinjuku, Tokyo, Japan')
        queries = [parse_qs(urlparse(url).query).get('q', [''])[0] for url in self._nominatim_hosts()]
        self.assertIn('sakura house', queries)
        self.assertNotIn('sakura house, Tokyo & Kyoto', queries)
        self.assertFalse(any('Kyoto' in q and 'Tokyo' in q for q in queries))
        self.assertFalse(any('viewbox=' in url or 'bounded=' in url for url in self.calls))
        self.assertFalse(self._vietmap_hosts())

    async def test_empty_query_hides_suggestions(self):
        empty = await self.client.get('/places', params={'q': 'abc'})
        self.assertEqual(empty.json()['suggestions'], [])
        self.assertEqual(self.calls, [])

    def test_destination_retry_skips_compound_city_and_existing_name(self):
        self.assertEqual(places.destination_retry_query('sakura house', 'Tokyo & Kyoto'), 'sakura house, Tokyo')
        self.assertEqual(places.destination_retry_query('Thé Villa', 'Đà Lạt'), 'Thé Villa, Đà Lạt')
        self.assertEqual(places.destination_retry_query('Shibuya Tokyo', 'Tokyo'), '')
        self.assertEqual(places.destination_retry_query('x', ''), '')

    async def test_vietnam_uses_vietmap_when_enabled(self):
        self.env['VIETMAP_ENABLED'] = 'true'
        self.env['VIETMAP_API_KEY'] = 'test-key'
        with patch.dict(os.environ, self.env, clear=False):
            result = await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt'})
        body = result.json()
        self.assertEqual(body['provider'], 'vietmap')
        self.assertEqual(body['suggestions'][0]['ref'], 'auto:the-villa')
        self.assertNotIn('lat', body['suggestions'][0])
        self.assertTrue(self._vietmap_hosts())
        self.assertFalse(self._nominatim_hosts())
        self.assertTrue(any('/autocomplete/v4' in url for url in self._vietmap_hosts()))
        self.assertFalse(any('/place/v4' in url for url in self.calls))

    async def test_international_never_calls_vietmap(self):
        self.env['VIETMAP_ENABLED'] = 'true'
        self.env['VIETMAP_API_KEY'] = 'test-key'
        with patch.dict(os.environ, self.env, clear=False):
            result = await self.client.get('/places', params={'q': 'sakura house', 'city': 'Tokyo'})
        self.assertEqual(result.json()['provider'], 'nominatim')
        self.assertFalse(self._vietmap_hosts())
        self.assertTrue(self._nominatim_hosts())

    async def test_vietmap_429_falls_back_to_nominatim(self):
        self.env['VIETMAP_ENABLED'] = 'true'
        self.env['VIETMAP_API_KEY'] = 'quota'
        with patch.dict(os.environ, self.env, clear=False):
            result = await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt'})
        self.assertEqual(result.json()['provider'], 'nominatim')
        self.assertTrue(self._vietmap_hosts())
        self.assertTrue(self._nominatim_hosts())

    async def test_one_destination_retry_when_first_page_has_no_local_hit(self):
        self.env['VIETMAP_ENABLED'] = 'true'
        self.env['VIETMAP_API_KEY'] = 'test-key'
        with patch.dict(os.environ, self.env, clear=False):
            result = await self.client.get('/places', params={'q': 'Puppy Farm', 'city': 'Đà Lạt'})
        texts = [parse_qs(urlparse(url).query).get('text', [''])[0] for url in self._vietmap_hosts() if '/autocomplete/v4' in url]
        self.assertEqual(texts.count('Puppy Farm'), 1)
        self.assertEqual(texts.count('Puppy Farm, Đà Lạt'), 1)
        self.assertEqual(result.json()['suggestions'][0]['ref'], 'auto:puppy-dalat')

    async def test_skip_retry_when_destination_already_in_query(self):
        self.env['VIETMAP_ENABLED'] = 'true'
        self.env['VIETMAP_API_KEY'] = 'test-key'
        with patch.dict(os.environ, self.env, clear=False):
            await self.client.get('/places', params={'q': 'Thé Villa Đà Lạt', 'city': 'Đà Lạt'})
        texts = [parse_qs(urlparse(url).query).get('text', [''])[0] for url in self._vietmap_hosts() if '/autocomplete/v4' in url]
        self.assertEqual(len(texts), 1)

    async def test_place_details_only_on_explicit_lookup(self):
        self.env['VIETMAP_ENABLED'] = 'true'
        self.env['VIETMAP_API_KEY'] = 'test-key'
        with patch.dict(os.environ, self.env, clear=False):
            search = await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt'})
            self.assertFalse(any('/place/v4' in url for url in self.calls))
            details = await self.client.get('/places/details', params={'refid': search.json()['suggestions'][0]['ref']})
        self.assertEqual(details.json()['lat'], 11.9416)
        self.assertEqual(details.json()['lng'], 108.4383)
        self.assertIn('Th%C3%A9%20Villa', details.json()['map'])
        self.assertNotIn('11.9416,108.4383', details.json()['map'])
        self.assertEqual(sum('/place/v4' in url for url in self.calls), 1)

    async def test_details_stay_off_when_vietmap_disabled(self):
        details = await self.client.get('/places/details', params={'refid': 'auto:the-villa'})
        self.assertEqual(details.json(), {})
        self.assertFalse(self._vietmap_hosts())

    async def test_forced_nominatim_skips_vietmap_on_vietnam_trip(self):
        self.env['VIETMAP_ENABLED'] = 'true'
        self.env['VIETMAP_API_KEY'] = 'test-key'
        with patch.dict(os.environ, self.env, clear=False):
            result = await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt', 'provider': 'nominatim'})
        self.assertEqual(result.json()['provider'], 'nominatim')
        self.assertFalse(self._vietmap_hosts())

    async def test_accent_fold_treats_da_lat_as_local(self):
        self.assertTrue(places._is_local(
            {'name': 'Puppy Farm', 'address': 'Da Lat, Lam Dong'},
            {'name': 'Đà Lạt', 'lat': 11.94, 'lng': 108.45},
        ))

    def test_secrets_and_quota_service_stay_out_of_the_module(self):
        source = (ROOT / 'app' / 'places.py').read_text()
        main = (ROOT / 'app' / 'main.py').read_text()
        self.assertNotIn('LocationQuotaService', source)
        self.assertNotIn('GOOGLE_MAPS', source + main)
        self.assertNotIn('maps.googleapis', source + main)
        self.assertNotIn('places.googleapis', source + main)
        self.assertNotIn('VITE_VIETMAP', source + main)
        self.assertFalse(hasattr(places, 'LocationQuotaService'))


if __name__ == '__main__':
    unittest.main()
