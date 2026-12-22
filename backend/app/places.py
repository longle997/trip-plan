"""Nominatim place suggestions for itinerary and hotel pickers. Never used for km."""
from __future__ import annotations

import asyncio
import time
from urllib.parse import quote

import httpx

NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
USER_AGENT = 'TripPlan/1.0 (https://github.com/longle997/trip-plan)'
TIMEOUT = 5.0
MAX_RESULTS = 5
MIN_INTERVAL_SECONDS = 1.0
CACHE_TTL_SECONDS = 30 * 60

_CACHE: dict[tuple[str, str], tuple[float, list]] = {}
_LOCK = asyncio.Lock()
_LAST_CALL = 0.0


def clear_cache():
    _CACHE.clear()


def _clean(value, maximum=160):
    text = ' '.join(str(value or '').split())
    return text[:maximum] if len(text) >= 2 else ''


def _biased_query(query, city):
    place = _clean(query)
    fallback = _clean(city, 80)
    if not place:
        return ''
    if fallback and fallback.casefold() not in place.casefold():
        return f'{place}, {fallback}'
    return place


def _pin_map(lat, lng, name=''):
    label = ' '.join(str(name or '').split())
    if label:
        return f'https://www.google.com/maps/search/?api=1&query={quote(label, safe="")}'
    return f'https://www.google.com/maps/search/?api=1&query={lat},{lng}'


async def _throttle():
    global _LAST_CALL
    async with _LOCK:
        now = time.monotonic()
        wait = MIN_INTERVAL_SECONDS - (now - _LAST_CALL)
        if wait > 0:
            await asyncio.sleep(wait)
        _LAST_CALL = time.monotonic()


async def search_places(query, city, client: httpx.AsyncClient):
    q = _biased_query(query, city)
    if not q:
        return []
    key = (q.casefold(), _clean(city, 80).casefold())
    cached = _CACHE.get(key)
    now = time.monotonic()
    if cached and now - cached[0] < CACHE_TTL_SECONDS:
        return cached[1]
    await _throttle()
    try:
        response = await client.get(
            NOMINATIM_URL,
            params={'q': q, 'format': 'json', 'limit': MAX_RESULTS, 'addressdetails': 1},
            headers={'User-Agent': USER_AGENT, 'Accept-Language': 'vi'},
            timeout=TIMEOUT,
            follow_redirects=False,
        )
        if response.status_code != 200:
            return []
        body = response.json()
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError):
        return []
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
        if len(results) >= MAX_RESULTS:
            break
    _CACHE[key] = (now, results)
    return results
