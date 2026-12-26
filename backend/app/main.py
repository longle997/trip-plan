"""TripPlan API consumed by the browser adapter and backed by Supabase."""
import os
import re
import secrets
import logging
from urllib.parse import urlsplit
from contextlib import asynccontextmanager
from datetime import date as Date
from uuid import UUID

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator
from starlette.concurrency import run_in_threadpool

from .auth import authenticate
from .membership import InvalidMember, activate_pending, update_membership
from .storage import InvalidUpload, StorageService, StorageUnavailable, MAX_IMAGE_BYTES
from .journey import day_journey
from .places import place_details, search_places
from .weather import day_weather

logger = logging.getLogger(__name__)


def _database_target_kind():
    try:
        host = (urlsplit(os.getenv('DATABASE_URL', '')).hostname or '').lower()
    except ValueError:
        return 'invalid'
    if host in ('localhost', '127.0.0.1', '::1'):
        return 'loopback'
    if host.endswith('.pooler.supabase.com'):
        return 'supabase-pooler'
    if host.startswith('db.') and host.endswith('.supabase.co'):
        return 'supabase-direct'
    return 'other-or-unconfigured'


def _failure_kind(error):
    # Do not log exception messages: drivers can include URLs and credentials.
    message = str(error).lower()
    if 'password authentication failed' in message:
        return 'database-authentication'
    if 'could not translate host name' in message or 'name or service not known' in message:
        return 'database-dns'
    if 'network is unreachable' in message or 'connection refused' in message or 'connection timed out' in message:
        return 'database-network'
    if 'permission denied' in message:
        return 'database-permission'
    return 'other'


@asynccontextmanager
async def lifespan(app: FastAPI):
    async with httpx.AsyncClient() as client:
        with httpx.Client() as storage_client:
            app.state.auth_client = client
            app.state.storage_client = storage_client
            yield


app = FastAPI(title='TripPlan API', lifespan=lifespan)
origins = [value.strip() for value in os.getenv('CORS_ORIGINS', 'http://localhost:5173').split(',') if value.strip()]
if '*' in origins:
    raise RuntimeError('CORS_ORIGINS must contain explicit origins')
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE'], allow_headers=['Authorization', 'Content-Type', 'If-Match', 'X-Trip-View-Key', 'X-Trip-Upload-Ticket'])


@app.get('/internal/cleanup')
async def scheduled_cleanup(authorization: str | None = Header(default=None)):
    secret = os.getenv('CRON_SECRET', '')
    if not secret or not secrets.compare_digest(authorization or '', f'Bearer {secret}'):
        raise HTTPException(401, 'Unauthorized')
    from .cleanup import run_once
    await run_in_threadpool(run_once)
    return {'ok': True}


@app.middleware('http')
async def prevent_caching(request: Request, call_next):
    try:
        response = await call_next(request)
    except Exception as error:
        logger.error('Request failed: exception=%s category=%s database_target=%s',
                     type(error).__name__, _failure_kind(error), _database_target_kind())
        response = JSONResponse(status_code=500, content={'detail': 'Internal server error'})
    response.headers['Cache-Control'] = 'no-store'
    return response


class TripCreate(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    mode: str
    date: Date | None = None

    @field_validator('title')
    @classmethod
    def trim_title(cls, value):
        value = value.strip()
        if not value:
            raise ValueError('Title is required')
        return value

    @field_validator('mode')
    @classmethod
    def valid_mode(cls, value):
        if value not in ('parts', 'hourly'):
            raise ValueError('Invalid schedule mode')
        return value

    @field_validator('date', mode='before')
    @classmethod
    def empty_date(cls, value):
        return None if value == '' else value


async def current_user(request: Request, authorization: str | None = Header(default=None)):
    return await authenticate(authorization, supabase_url=os.getenv('SUPABASE_URL', ''), publishable_key=os.getenv('SUPABASE_PUBLISHABLE_KEY', ''), client=request.app.state.auth_client)


def store(request: Request):
    if hasattr(request.app.state, 'store'):
        return request.app.state.store
    url = os.getenv('DATABASE_URL')
    if not url:
        raise HTTPException(503, 'Database is not configured')
    try:
        import psycopg
        from .store import TripStore
    except ImportError:
        raise HTTPException(503, 'Database driver is not installed') from None
    return TripStore.from_dsn(url, asset_url=lambda trip_id, asset_id: f'/trips/{trip_id}/assets/{asset_id}')


def require_user(user):
    if user is None:
        raise HTTPException(401, 'Authentication required', headers={'WWW-Authenticate': 'Bearer'})
    return user


def revision(value: str | None):
    if value is None:
        raise HTTPException(428, 'If-Match is required')
    if not re.fullmatch(r'"[1-9][0-9]{0,18}"', value):
        raise HTTPException(400, 'Invalid If-Match revision')
    parsed = int(value[1:-1])
    if parsed > 9223372036854775807:
        raise HTTPException(400, 'Invalid If-Match revision')
    return parsed


async def perform(call, *args):
    from .store import Forbidden, RevisionConflict, TripNotFound, UnsupportedTripContent
    try:
        return await run_in_threadpool(call, *args)
    except TripNotFound:
        raise HTTPException(404, 'Trip unavailable') from None
    except Forbidden:
        raise HTTPException(403, 'Access denied') from None
    except RevisionConflict:
        raise HTTPException(409, 'Trip revision conflict') from None
    except UnsupportedTripContent:
        raise HTTPException(501, 'Trip content operations are not implemented') from None
    except InvalidMember:
        raise HTTPException(400, 'Invalid member email') from None
    except StorageUnavailable:
        raise HTTPException(503, 'Image storage unavailable') from None
    except (ValueError, TypeError, KeyError):
        raise HTTPException(422, 'Invalid trip data') from None
    except Exception as error:
        try:
            from psycopg import IntegrityError, DataError
        except ImportError:
            raise error
        if isinstance(error, (IntegrityError, DataError)):
            raise HTTPException(422, 'Invalid trip data') from None
        raise


def image_store(request: Request, db=Depends(store)):
    if hasattr(request.app.state, 'image_store'):
        return request.app.state.image_store
    required = ['SUPABASE_URL', 'SUPABASE_SECRET_KEY', 'SUPABASE_STORAGE_BUCKET', 'API_PUBLIC_URL', 'UPLOAD_TICKET_SECRET']
    if any(not os.getenv(key) for key in required):
        raise HTTPException(503, 'Image storage is not configured')
    try:
        return StorageService(db._connect, request.app.state.storage_client,
            supabase_url=os.environ['SUPABASE_URL'], service_key=os.environ['SUPABASE_SECRET_KEY'],
            bucket=os.environ['SUPABASE_STORAGE_BUCKET'], api_url=os.environ['API_PUBLIC_URL'],
            ticket_secret=os.environ['UPLOAD_TICKET_SECRET'].encode('utf-8'))
    except ValueError:
        raise HTTPException(503, 'Image storage is not configured') from None


class UploadInit(BaseModel):
    name: str
    type: str
    size: int


@app.post('/trips/{trip_id}/uploads')
async def init_upload(trip_id: UUID, body: UploadInit, user=Depends(current_user), images=Depends(image_store)):
    require_user(user)
    return await perform(images.initialize, trip_id, user, body.name, body.type, body.size)


@app.put('/trips/{trip_id}/uploads/{asset_id}/data')
async def upload_data(trip_id: UUID, asset_id: UUID, request: Request, ticket: str | None = Header(default=None, alias='X-Trip-Upload-Ticket'), images=Depends(image_store)):
    if not ticket:
        raise HTTPException(401, 'Upload ticket required')
    chunks, total = [], 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_IMAGE_BYTES:
            raise HTTPException(413, 'Image is too large')
        chunks.append(chunk)
    return await perform(images.upload, trip_id, asset_id, ticket, b''.join(chunks))


@app.post('/trips/{trip_id}/uploads/{asset_id}/complete')
async def complete_upload(trip_id: UUID, asset_id: UUID, user=Depends(current_user), images=Depends(image_store)):
    require_user(user)
    return await perform(images.complete, trip_id, asset_id, user)


@app.get('/trips/{trip_id}/assets/{asset_id}')
async def read_image(trip_id: UUID, asset_id: UUID, user=Depends(current_user), view_key: str | None = Header(default=None, alias='X-Trip-View-Key'), images=Depends(image_store)):
    body, mime = await perform(images.read, trip_id, asset_id, user, view_key)
    return Response(body, media_type=mime, headers={'X-Content-Type-Options': 'nosniff'})


@app.get('/health')
def health():
    return {'status': 'ok'}


@app.get('/weather')
async def itinerary_weather(request: Request, date: str = '', location: str = '', city: str = ''):
    client = getattr(request.app.state, 'weather_client', None) or getattr(request.app.state, 'auth_client', None)
    if client is not None:
        return await day_weather(date, location, client, city)
    async with httpx.AsyncClient() as fallback:
        return await day_weather(date, location, fallback, city)


@app.get('/places/details')
async def place_lookup(request: Request, refid: str = ''):
    client = getattr(request.app.state, 'weather_client', None) or getattr(request.app.state, 'auth_client', None)
    if client is not None:
        body = await place_details(refid, client)
    else:
        async with httpx.AsyncClient() as fallback:
            body = await place_details(refid, fallback)
    return body or {}


@app.get('/places')
async def place_suggestions(request: Request, q: str = '', city: str = '', provider: str = ''):
    client = getattr(request.app.state, 'weather_client', None) or getattr(request.app.state, 'auth_client', None)
    if client is not None:
        return await search_places(q, city, client, provider)
    async with httpx.AsyncClient() as fallback:
        return await search_places(q, city, fallback, provider)


@app.get('/journey')
async def itinerary_journey(
    request: Request,
    pin: list[str] = Query(default=[]),
    stop: list[str] = Query(default=[]),
    profile: str = 'driving',
):
    del stop  # Place names must never be geocoded for km.
    client = getattr(request.app.state, 'weather_client', None) or getattr(request.app.state, 'auth_client', None)
    if client is not None:
        return await day_journey(pin, client, profile)
    async with httpx.AsyncClient() as fallback:
        return await day_journey(pin, fallback, profile)


@app.post('/trips', status_code=201)
async def create_trip(body: TripCreate, user=Depends(current_user), db=Depends(store)):
    require_user(user)
    return await perform(db.create_trip, user, body.title, body.mode, body.date.isoformat() if body.date else None)


@app.get('/trips')
async def list_trips(user=Depends(current_user), db=Depends(store)):
    require_user(user)
    return await perform(db.list_trips, user)


@app.get('/trips/{trip_id}')
async def get_trip(trip_id: UUID, user=Depends(current_user), view_key: str | None = Header(default=None, alias='X-Trip-View-Key'), db=Depends(store)):
    if user is not None:
        await perform(activate_pending, db._connect, trip_id, user)
    return await perform(db.get_trip, trip_id, user, view_key)


class MembershipChange(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    remove: bool = False
    person_id: UUID | None = None


@app.put('/trips/{trip_id}')
async def save_trip(trip_id: UUID, body: dict, user=Depends(current_user), if_match: str | None = Header(default=None, alias='If-Match'), db=Depends(store)):
    require_user(user)
    return await perform(db.save_trip, trip_id, user, revision(if_match), body)


@app.post('/trips/{trip_id}/members')
async def change_membership(trip_id: UUID, body: MembershipChange, user=Depends(current_user), if_match: str | None = Header(default=None, alias='If-Match'), db=Depends(store)):
    require_user(user)
    return await perform(update_membership, db, trip_id, user, revision(if_match), body.email, body.remove, body.person_id)


@app.get('/trips/{trip_id}/share/validate', status_code=204)
async def validate_share(trip_id: UUID, view_key: str | None = Header(default=None, alias='X-Trip-View-Key'), db=Depends(store)):
    await perform(db.verify_view_key, trip_id, view_key)
    return Response(status_code=204)


@app.post('/trips/{trip_id}/share/rotate')
async def rotate_share(trip_id: UUID, user=Depends(current_user), if_match: str | None = Header(default=None, alias='If-Match'), db=Depends(store)):
    require_user(user)
    return await perform(db.rotate_share, trip_id, user, revision(if_match))


@app.delete('/trips/{trip_id}', status_code=204)
async def delete_trip(trip_id: UUID, user=Depends(current_user), if_match: str | None = Header(default=None, alias='If-Match'), db=Depends(store)):
    require_user(user)
    await perform(db.delete_trip, trip_id, user, revision(if_match))
    return Response(status_code=204)

# A share key grants only ballot submission, never general trip mutation.
@app.post('/trips/{trip_id}/polls')
async def create_poll(trip_id: UUID, body: dict, user=Depends(current_user), if_match: str | None = Header(default=None, alias='If-Match'), db=Depends(store)):
    from .polls import mutate
    require_user(user)
    return await perform(mutate, db, 'create', trip_id, user, revision(if_match), None, body)


@app.patch('/trips/{trip_id}/polls/{poll_id}')
async def update_poll(trip_id: UUID, poll_id: UUID, body: dict, user=Depends(current_user), if_match: str | None = Header(default=None, alias='If-Match'), db=Depends(store)):
    from .polls import mutate
    require_user(user)
    return await perform(mutate, db, 'update', trip_id, user, revision(if_match), poll_id, body)


@app.delete('/trips/{trip_id}/polls/{poll_id}')
async def delete_poll(trip_id: UUID, poll_id: UUID, user=Depends(current_user), if_match: str | None = Header(default=None, alias='If-Match'), db=Depends(store)):
    from .polls import mutate
    require_user(user)
    return await perform(mutate, db, 'delete', trip_id, user, revision(if_match), poll_id)


@app.post('/trips/{trip_id}/polls/{poll_id}/ballots')
async def cast_ballot(trip_id: UUID, poll_id: UUID, body: dict, user=Depends(current_user), view_key: str | None = Header(default=None, alias='X-Trip-View-Key'), db=Depends(store)):
    from .polls import mutate
    require_user(user)
    if set(body) != {'optionId'}:
        raise HTTPException(400, 'Invalid ballot')
    return await perform(mutate, db, 'vote', trip_id, user, None, poll_id, body)


@app.delete('/trips/{trip_id}/polls/{poll_id}/ballots/{member_id}')
async def reset_ballot(trip_id: UUID, poll_id: UUID, member_id: UUID, user=Depends(current_user), if_match: str | None = Header(default=None, alias='If-Match'), db=Depends(store)):
    from .polls import mutate
    require_user(user)
    return await perform(mutate, db, 'reset', trip_id, user, revision(if_match), poll_id, None, member_id)
