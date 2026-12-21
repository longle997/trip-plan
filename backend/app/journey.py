"""Straight-line daily journey distance from Nominatim-geocoded stops."""
from __future__ import annotations

import time
from math import atan2, cos, radians, sin, sqrt

import httpx

EARTH_KM = 6371.0088
CACHE_TTL_SECONDS = 30 * 60
MAX_STOPS = 24
TIMEOUT = 5.0
NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
USER_AGENT = 'TripPlan/1.0 (https://github.com/longle997/trip-plan)'

_CACHE: dict[tuple[str, ...], tuple[float, dict]] = {}
_GEO_CACHE: dict[str, tuple[float, float] | None] = {}


def clear_cache():
    _CACHE.clear()
    _GEO_CACHE.clear()


def empty_journey():
    return {'km': None}


def haversine_km(lat1, lon1, lat2, lon2):
    rlat1, rlon1, rlat2, rlon2 = (radians(lat1), radians(lon1), radians(lat2), radians(lon2))
    dlat = rlat2 - rlat1
    dlon = rlon2 - rlon1
    a = sin(dlat / 2) ** 2 + cos(rlat1) * cos(rlat2) * sin(dlon / 2) ** 2
    return 2 * EARTH_KM * atan2(sqrt(a), sqrt(1 - a))


def _clean_stops(stops):
    cleaned = []
    for stop in (stops or [])[:MAX_STOPS]:
        place = ' '.join(str(stop or '').split())
        if len(place) < 2:
            continue
        cleaned.append(place[:160])
    return cleaned


async def _geocode(client, location):
    folded = location.casefold()
    if folded in _GEO_CACHE:
        return _GEO_CACHE[folded]
    try:
        response = await client.get(
            NOMINATIM_URL,
            params={'q': location, 'format': 'json', 'limit': 1},
            headers={'User-Agent': USER_AGENT, 'Accept-Language': 'vi'},
            timeout=TIMEOUT,
            follow_redirects=False,
        )
        if response.status_code != 200:
            _GEO_CACHE[folded] = None
            return None
        body = response.json()
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError):
        _GEO_CACHE[folded] = None
        return None
    first = body[0] if isinstance(body, list) and body else None
    if not isinstance(first, dict):
        _GEO_CACHE[folded] = None
        return None
    try:
        point = (float(first['lat']), float(first['lon']))
    except (KeyError, TypeError, ValueError):
        _GEO_CACHE[folded] = None
        return None
    _GEO_CACHE[folded] = point
    return point


async def day_journey(stops, client: httpx.AsyncClient):
    cleaned = _clean_stops(stops)
    if len(cleaned) < 2:
        return empty_journey()
    key = tuple(place.casefold() for place in cleaned)
    cached = _CACHE.get(key)
    now = time.monotonic()
    if cached and now - cached[0] < CACHE_TTL_SECONDS:
        return cached[1]
    try:
        points = [await _geocode(client, place) for place in cleaned]
        total = 0.0
        for start, end in zip(points, points[1:]):
            if start is None or end is None:
                continue
            total += haversine_km(start[0], start[1], end[0], end[1])
        rounded = round(total, 1)
        result = empty_journey() if rounded <= 0 else {'km': rounded}
    except (httpx.HTTPError, httpx.InvalidURL, TypeError, ValueError, KeyError):
        result = empty_journey()
    _CACHE[key] = (now, result)
    return result
