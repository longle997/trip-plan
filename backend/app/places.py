"""Nominatim place suggestions for itinerary and hotel pickers. Never used for km."""
from __future__ import annotations

import asyncio
import re
import time
from urllib.parse import quote

import httpx

NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
USER_AGENT = 'TripPlan/1.0 (https://github.com/longle997/trip-plan)'
TIMEOUT = 5.0
MAX_RESULTS = 5
FETCH_LIMIT = 10
MAX_LOOKUPS = 3
MIN_INTERVAL_SECONDS = 1.0
CACHE_TTL_SECONDS = 30 * 60
CITY_SPLIT = re.compile(r'\s*(?:[&/|,+]| and | và )\s*', re.IGNORECASE)

_CACHE: dict[tuple[str, str], tuple[float, list]] = {}
_LOCK = asyncio.Lock()
_LAST_CALL = 0.0


def clear_cache():
    _CACHE.clear()


def _clean(value, maximum=160):
    text = ' '.join(str(value or '').split())
    return text[:maximum] if len(text) >= 2 else ''


def city_tokens(city):
    raw = _clean(city, 80)
    if not raw:
        return []
    parts = [part for part in (_clean(item, 80) for item in CITY_SPLIT.split(raw)) if part]
    tokens = []
    seen = set()
    for part in parts or [raw]:
        key = part.casefold()
        if key in seen:
            continue
        seen.add(key)
        tokens.append(part)
    return tokens


def query_variants(query, city):
    place = _clean(query)
    if not place:
        return []
    folded = place.casefold()
    variants = []
    seen = set()

    def add(value):
        text = _clean(value)
        key = text.casefold()
        if not text or key in seen:
            return
        seen.add(key)
        variants.append(text)

    for token in city_tokens(city)[:2]:
        if token.casefold() not in folded:
            add(f'{place}, {token}')
    add(place)
    for token in city_tokens(city)[:1]:
        if token.casefold() not in folded:
            add(f'{place} {token}')
    return variants[:MAX_LOOKUPS]


def _score(name, cities):
    folded = name.casefold()
    for index, city in enumerate(cities):
        if city.casefold() in folded:
            return index
    return 100


def _pin_map(lat, lng, name=''):
    label = ' '.join(str(name or '').split())
    if label:
        return f'https://www.google.com/maps/search/?api=1&query={quote(label, safe="")}'
    return f'https://www.google.com/maps/search/?api=1&query={lat},{lng}'


def _rows_from_body(body):
    rows = body if isinstance(body, list) else []
    results = []
    seen = set()
    for item in rows:
        if not isinstance(item, dict):
            continue
        try:
            lat = float(item['lat'])
            lng = float(item['lon'])
        except (KeyError, TypeError, ValueError):
            continue
        if not -90 <= lat <= 90 or not -180 <= lng <= 180:
            continue
        name = ' '.join(str(item.get('display_name') or item.get('name') or '').split())[:160]
        if not name:
            continue
        stamp = (round(lat, 6), round(lng, 6))
        if stamp in seen:
            continue
        seen.add(stamp)
        results.append({'name': name, 'lat': lat, 'lng': lng, 'map': _pin_map(lat, lng, name)})
    return results


async def _throttle():
    global _LAST_CALL
    async with _LOCK:
        now = time.monotonic()
        wait = MIN_INTERVAL_SECONDS - (now - _LAST_CALL)
        if wait > 0:
            await asyncio.sleep(wait)
        _LAST_CALL = time.monotonic()


async def _nominatim(client, q):
    await _throttle()
    response = await client.get(
        NOMINATIM_URL,
        params={
            'q': q,
            'format': 'json',
            'limit': FETCH_LIMIT,
            'addressdetails': 1,
        },
        headers={'User-Agent': USER_AGENT, 'Accept-Language': 'vi,en;q=0.8'},
        timeout=TIMEOUT,
        follow_redirects=False,
    )
    if response.status_code != 200:
        return []
    return _rows_from_body(response.json())


async def search_places(query, city, client: httpx.AsyncClient):
    variants = query_variants(query, city)
    if not variants:
        return []
    key = (_clean(query).casefold(), _clean(city, 80).casefold())
    cached = _CACHE.get(key)
    now = time.monotonic()
    if cached and now - cached[0] < CACHE_TTL_SECONDS:
        return cached[1]
    cities = city_tokens(city)
    merged = []
    seen = set()
    try:
        for q in variants:
            for item in await _nominatim(client, q):
                stamp = (round(item['lat'], 6), round(item['lng'], 6))
                if stamp in seen:
                    continue
                seen.add(stamp)
                merged.append(item)
            if len(merged) >= MAX_RESULTS:
                break
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError):
        if not merged:
            return []
    merged.sort(key=lambda item: _score(item['name'], cities))
    results = merged[:MAX_RESULTS]
    _CACHE[key] = (now, results)
    return results
