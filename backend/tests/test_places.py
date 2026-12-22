import unittest
from urllib.parse import parse_qs, urlparse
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
                    return httpx.Response(200, json=[{
                        'display_name': 'SAKURA HOUSE, Shinjuku, Tokyo, Japan',
                        'lat': '35.703425',
                        'lon': '139.7089058',
                    }])
                if query == 'sakura house':
                    return httpx.Response(200, json=[{
                        'display_name': 'SAKURA HOUSE, Shinjuku, Tokyo, Japan',
                        'lat': '35.703425',
                        'lon': '139.7089058',
                    }, {
                        'display_name': 'Sakura House, Melbourne, Australia',
                        'lat': '-37.86915',
                        'lon': '145.243127',
                    }])
                if 'Thé Villa' in query:
                    if 'Đà Lạt' in query or 'Da Lat' in query:
                        return httpx.Response(200, json=[{
                            'display_name': 'Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam',
                            'lat': '11.9416',
                            'lon': '108.4383',
                        }])
                    return httpx.Response(200, json=[{
                        'display_name': 'The Villa, Saint Mary, Jamaica',
                        'lat': '18.2528895',
                        'lon': '-76.8605232',
                    }])
                if query.startswith('Shibuya'):
                    return httpx.Response(200, json=[{
                        'display_name': 'Shibuya, Tokyo, Japan',
                        'lat': '35.6637109',
                        'lon': '139.6976941',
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
        self.assertGreaterEqual(len(body), 1)
        self.assertLessEqual(len(body), 5)
        self.assertEqual(body[0]['name'], 'Thé Villa, Đà Lạt, Lâm Đồng, Việt Nam')
        self.assertEqual(body[0]['lat'], 11.9416)
        self.assertIn('maps/search/?api=1&query=', body[0]['map'])
        self.assertIn('Th%C3%A9%20Villa', body[0]['map'])
        self.assertNotIn('11.9416,108.4383', body[0]['map'])
        self.assertTrue(all('nominatim.openstreetmap.org' in url for url in self.calls))
        self.assertTrue(any('addressdetails=1' in url for url in self.calls))
        self.assertFalse(any('countrycodes=' in url for url in self.calls))
        first = len(self.calls)
        await self.client.get('/places', params={'q': 'Thé Villa', 'city': 'Đà Lạt'})
        self.assertEqual(len(self.calls), first)

    async def test_compound_trip_title_does_not_empty_sakura_house(self):
        result = await self.client.get('/places', params={'q': 'sakura house', 'city': 'Tokyo & Kyoto'})
        body = result.json()
        self.assertEqual(body[0]['name'], 'SAKURA HOUSE, Shinjuku, Tokyo, Japan')
        queries = [parse_qs(urlparse(url).query).get('q', [''])[0] for url in self.calls]
        self.assertIn('sakura house, Tokyo', queries)
        self.assertNotIn('sakura house, Tokyo & Kyoto', queries)
        self.assertFalse(any('Kyoto' in q and 'Tokyo' in q for q in queries))
        self.assertFalse(any('viewbox=' in url or 'bounded=' in url for url in self.calls))

    async def test_empty_query_hides_suggestions(self):
        empty = await self.client.get('/places', params={'q': 'x'})
        self.assertEqual(empty.json(), [])
        self.assertEqual(self.calls, [])

    def test_query_variants_split_compound_city(self):
        self.assertEqual(
            places.query_variants('sakura house', 'Tokyo & Kyoto'),
            ['sakura house, Tokyo', 'sakura house', 'sakura house Tokyo'],
        )
        self.assertEqual(
            places.query_variants('Thé Villa', 'Đà Lạt'),
            ['Thé Villa, Đà Lạt', 'Thé Villa', 'Thé Villa Đà Lạt'],
        )
        self.assertEqual(places.query_variants('Shibuya', 'Tokyo'), ['Shibuya, Tokyo', 'Shibuya', 'Shibuya Tokyo'])
        self.assertEqual(places.query_variants('x', ''), [])
