"""PostgreSQL trip persistence and revision-checked full trip updates.

The connection factory must return a psycopg connection. SQL is parameterized;
all mutations lock the trip row before authorization and revision checks.
"""
from __future__ import annotations

from contextlib import closing
from datetime import date
from hashlib import sha256
from hmac import compare_digest
import secrets
from uuid import UUID, uuid4
from .settlement import validate_settlement, validate_fund_contributions, validate_member_replacement, validate_contribution_removals


class TripNotFound(Exception):
    """The trip is absent or the caller cannot access it."""


class Forbidden(Exception):
    """An authenticated user cannot perform this operation."""


class RevisionConflict(Exception):
    """A caller's view of the trip is stale."""


class UnsupportedTripContent(Exception):
    """The initial backend slice cannot safely represent existing content."""


STANDARD_SECTIONS = ("itinerary", "people", "expenses", "hotel", "transit", "favourite")


def open_connection(dsn):
    """Open Postgres without prepared statements.

    Supabase's transaction pooler raises DuplicatePreparedStatement when psycopg 3
    caches PREPARE names on backends that PgBouncer later reassigns.
    """
    import psycopg
    return psycopg.connect(dsn, prepare_threshold=None)


def _uuid(value):
    try:
        return UUID(str(value))
    except (ValueError, TypeError, AttributeError):
        raise TripNotFound() from None


def _role(owner_id, editor_ids, token_hash, user_id, view_key, *, is_admin=False):
    """Return the caller's most privileged role, or None when inaccessible."""
    if user_id is not None and (is_admin or str(owner_id) == str(user_id)):
        return "owner"
    if user_id is not None and any(str(editor) == str(user_id) for editor in editor_ids):
        return "editor"
    if isinstance(view_key, str) and 0 < len(view_key) <= 512 and token_hash is not None:
        actual = sha256(view_key.encode("utf-8")).digest()
        if compare_digest(bytes(token_hash), actual):
            return "viewer"
    return None


class TripStore:
    def __init__(self, connect, asset_url=None):
        self._connect = connect
        self._asset_url = asset_url

    def list_trips(self, user_id):
        from .membership import activate_pending
        user_id = _uuid(user_id)
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            cur.execute('''SELECT p.trip_id FROM trip_plan.pending_editors p
                JOIN auth.users u ON lower(u.email)=p.email
                WHERE u.id=%s AND u.email_confirmed_at IS NOT NULL
                AND (SELECT count(*) FROM auth.users c WHERE lower(c.email)=p.email AND c.email_confirmed_at IS NOT NULL)=1
                ORDER BY p.trip_id''', (user_id,))
            pending = [row[0] for row in cur.fetchall()]
        for trip_id in pending:
            activate_pending(self._connect, trip_id, user_id)
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            cur.execute('''SELECT t.id, t.title, (SELECT d.day_date FROM trip_plan.days d WHERE d.trip_id=t.id ORDER BY d.position LIMIT 1),
                CASE WHEN t.owner_id=%s THEN 'owner' ELSE 'editor' END
                FROM trip_plan.trips t WHERE t.owner_id=%s OR EXISTS
                (SELECT 1 FROM trip_plan.trip_editors e WHERE e.trip_id=t.id AND e.user_id=%s)
                ORDER BY t.title, t.id''', (user_id, user_id, user_id))
            return {'trips': [{'id': str(i), 'title': title, 'date': date.isoformat() if date else '', 'role': role} for i, title, date, role in cur.fetchall()]}

    @classmethod
    def from_dsn(cls, dsn, asset_url=None):
        return cls(lambda: open_connection(dsn), asset_url)

    @staticmethod
    def _locked_trip(cursor, trip_id, user_id, view_key=None, *, write=False):
        # A common trip-row lock serializes membership changes, token rotation,
        # deletion and edits. Check the user's role only after acquiring the lock.
        cursor.execute(
            "SELECT owner_id, title, schedule_mode, revision FROM trip_plan.trips WHERE id = %s "
            + ("FOR UPDATE" if write else "FOR SHARE"), (trip_id,),
        )
        row = cursor.fetchone()
        if row is None:
            raise TripNotFound()
        cursor.execute("SELECT user_id FROM trip_plan.trip_editors WHERE trip_id = %s", (trip_id,))
        editors = [entry[0] for entry in cursor.fetchall()]
        cursor.execute("SELECT token_sha256 FROM trip_plan.view_links WHERE trip_id = %s", (trip_id,))
        token_row = cursor.fetchone()
        is_admin = False
        if user_id is not None and str(row[0]) != str(user_id):
            cursor.execute("SELECT EXISTS (SELECT 1 FROM trip_plan.global_admins WHERE user_id = %s)", (user_id,))
            is_admin = cursor.fetchone()[0]
        role = _role(row[0], editors, token_row[0] if token_row else None, user_id, view_key, is_admin=is_admin)
        if role is None:
            raise TripNotFound()
        return row, role

    def _snapshot(self, cursor, trip_id, row, role, viewer_id=None):
        def query(sql, params=(trip_id,)):
            cursor.execute(sql, params)
            return cursor.fetchall()

        def text_date(value):
            return value.isoformat() if value is not None else ''

        def text_time(value):
            return value.strftime('%H:%M') if value is not None else ''

        # Only expose an authorized proxy URL, never an object key.
        asset_meta = {str(asset_id): name for asset_id, name in query(
            'SELECT id, original_name FROM trip_plan.assets WHERE trip_id=%s')}

        def asset(asset_id):
            if asset_id is None:
                return None
            key = str(asset_id)
            if key not in asset_meta or self._asset_url is None:
                raise UnsupportedTripContent()
            return {'id': key, 'name': asset_meta[key], 'url': self._asset_url(str(trip_id), key)}

        activities = {}
        for aid, did, part, name, detail, location, maps, start, note, values, lat, lng in query(
            'SELECT id,day_id,part,name,detail,location,map_url,start_time,note,custom_values,lat,lng FROM trip_plan.activities WHERE trip_id=%s ORDER BY position'):
            activity = {'id': str(aid), 'part': part, 'name': name, 'detail': detail, 'location': location, 'map': maps, 'time': text_time(start), 'note': note, 'values': values}
            if lat is not None and lng is not None:
                activity['lat'] = lat
                activity['lng'] = lng
            activities.setdefault(str(did), []).append(activity)
        days = [{'id': str(did), 'date': text_date(day_date), 'activities': activities.get(str(did), [])} for did, day_date in query(
            'SELECT id,day_date FROM trip_plan.days WHERE trip_id=%s ORDER BY position')]
        sections = query('SELECT id,section_key,name,is_custom FROM trip_plan.sections WHERE trip_id=%s ORDER BY position')
        by_section = {str(sid): key for sid, key, _name, _custom in sections}
        columns = {}
        for cid, sid, name, kind, choices in query('SELECT id,section_id,name,kind,choices FROM trip_plan.custom_columns WHERE trip_id=%s ORDER BY position'):
            columns.setdefault(by_section[str(sid)], []).append({'id': str(cid), 'name': name, 'type': kind, 'choices': choices})
        custom_rows = {}
        for rid, sid, name, values in query('SELECT id,section_id,name,custom_values FROM trip_plan.custom_rows WHERE trip_id=%s ORDER BY position'):
            custom_rows.setdefault(str(sid), []).append({'id': str(rid), 'name': name, 'values': values})
        custom_sections = [{'id': key, 'name': name, 'rows': custom_rows.get(str(sid), [])} for sid, key, name, custom in sections if custom]
        people = [{'id': str(pid), 'name': name, 'phone': phone, 'values': values} for pid, name, phone, values in query('SELECT id,name,phone,custom_values FROM trip_plan.people WHERE trip_id=%s ORDER BY position')]
        expenses = []
        for eid, name, amount, payer, expense_date, expense_time, notes, receipt, values, activity_id in query('SELECT id,name,amount,payer,expense_date,expense_time,notes,receipt_asset_id,custom_values,activity_id FROM trip_plan.expenses WHERE trip_id=%s ORDER BY position'):
            entry = {'id': str(eid), 'name': name, 'amount': amount, 'payer': payer, 'date': text_date(expense_date), 'time': text_time(expense_time), 'notes': notes, 'values': values}
            if receipt:
                entry['bill'] = asset(receipt)
            if activity_id:
                entry['activityId'] = str(activity_id)
            expenses.append(entry)
        photos = {}
        for hotel_id, aid in query('SELECT hotel_id,asset_id FROM trip_plan.hotel_photos WHERE trip_id=%s ORDER BY position'):
            photos.setdefault(str(hotel_id), []).append(asset(aid))
        hotels = []
        for hid, name, location, phone, values, maps, lat, lng in query('SELECT id,name,location,phone,custom_values,map_url,lat,lng FROM trip_plan.hotels WHERE trip_id=%s ORDER BY position'):
            hotel = {'id': str(hid), 'name': name, 'location': location, 'phone': phone, 'photos': photos.get(str(hid), []), 'values': values, 'map': maps or ''}
            if lat is not None and lng is not None:
                hotel['lat'] = lat
                hotel['lng'] = lng
            hotels.append(hotel)
        # Kept as an empty compatibility field; hotel-specific voting is retired.
        votes = {}
        transit = [{'id': str(tid), 'name': name, 'mode': mode, 'start': text_time(start), 'arrival': text_time(arrival), 'arrivalDate': text_date(arrival_date), 'pickup': pickup, 'phone': phone, 'date': text_date(travel_date), 'values': values} for tid, name, mode, start, arrival, arrival_date, pickup, phone, travel_date, values in query('SELECT id,name,mode,start_time,arrival_time,arrival_date,pickup,phone,transit_date,custom_values FROM trip_plan.transit WHERE trip_id=%s ORDER BY position')]
        rentals = [{'id': str(rid), 'name': name, 'phone': phone, 'location': location, 'pickupDate': text_date(pickup), 'returnDate': text_date(ret), 'values': values} for rid, name, phone, location, pickup, ret, values in query('SELECT id,name,phone,location,pickup_date,return_date,custom_values FROM trip_plan.rental_vehicles WHERE trip_id=%s ORDER BY position')]
        checkin_photos = {}
        for checkin_id, aid in query('SELECT check_in_id,asset_id FROM trip_plan.check_in_photos WHERE trip_id=%s ORDER BY position'):
            checkin_photos.setdefault(str(checkin_id), []).append(asset(aid))
        check_ins = [{'id': str(cid), 'place': place, 'location': location, 'fee': fee, 'photos': checkin_photos.get(str(cid), [])} for cid, place, location, fee in query('SELECT id,place,location,fee FROM trip_plan.check_ins WHERE trip_id=%s ORDER BY position')]
        menu_photos = {}
        for food_id, aid in query('SELECT food_place_id,asset_id FROM trip_plan.food_place_photos WHERE trip_id=%s ORDER BY position'):
            menu_photos.setdefault(str(food_id), []).append(asset(aid))
        food_places = [{'id': str(fid), 'name': name, 'location': location, 'priceText': price, 'hours': hours, 'eaten': eaten, 'photos': menu_photos.get(str(fid), [])} for fid, name, location, price, hours, eaten in query('SELECT id,name,location,price_text,hours,eaten FROM trip_plan.food_places WHERE trip_id=%s ORDER BY position')]
        trip = {'id': str(trip_id), 'title': row[1], 'mode': row[2], 'revision': row[3], 'days': days, 'people': people, 'expenses': expenses, 'hotels': hotels, 'votes': votes, 'transit': transit, 'rentalVehicles': rentals, 'checkIns': check_ins, 'foodPlaces': food_places, 'customSections': custom_sections, 'columns': columns, 'sectionOrder': [key for _sid, key, _name, _custom in sections if key != 'rentalVehicles']}
        cover = query('SELECT asset_id FROM trip_plan.trip_covers WHERE trip_id=%s')
        if cover:
            trip['coverImage'] = asset(cover[0][0])
        fund = query('SELECT initial_amount FROM trip_plan.funds WHERE trip_id=%s')
        if fund:
            additions = [{'id': str(aid), 'amount': amount, 'date': text_date(added_date)} for aid, amount, added_date in query('SELECT id,amount,contribution_date FROM trip_plan.fund_additions WHERE trip_id=%s ORDER BY position')]
            trip['fund'] = {'initial': fund[0][0], 'contributions': additions}
        if query("SELECT to_regclass('trip_plan.trip_settlement') IS NOT NULL", ())[0][0]:
            settlement = query('SELECT content FROM trip_plan.trip_settlement WHERE trip_id=%s')
            if settlement:
                trip['settlement'] = settlement[0][0]
        if role != 'viewer':
            trip['ownerId'] = str(row[0])
            emails = query('SELECT u.email FROM trip_plan.trip_editors e JOIN auth.users u ON u.id=e.user_id WHERE e.trip_id=%s AND u.email IS NOT NULL ORDER BY u.email')
            pending = query('SELECT email FROM trip_plan.pending_editors WHERE trip_id=%s ORDER BY email')
            trip['members'] = sorted({email.lower() for (email,) in emails + pending if email})
        from .polls import snapshot as poll_snapshot
        trip['polls'] = poll_snapshot(cursor, trip_id, role == 'editor' or (viewer_id is not None and str(row[0]) == str(viewer_id)))
        return {'trip': trip, 'role': role}

    def create_trip(self, user_id, title, mode, start_date=None):
        owner_id = _uuid(user_id)
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 100:
            raise ValueError("Invalid trip title")
        if mode not in ("parts", "hourly"):
            raise ValueError("Invalid schedule mode")
        if start_date:
            try:
                start_date = date.fromisoformat(start_date)
            except (TypeError, ValueError):
                raise ValueError("Invalid start date") from None
        else:
            start_date = None
        trip_id, day_id = uuid4(), uuid4()
        key = secrets.token_urlsafe(32)
        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                cur.execute("INSERT INTO trip_plan.trips(id,owner_id,title,schedule_mode) VALUES (%s,%s,%s,%s) RETURNING revision", (trip_id, owner_id, title.strip(), mode))
                revision = cur.fetchone()[0]
                cur.execute("INSERT INTO trip_plan.view_links(trip_id,token_sha256) VALUES (%s,%s)", (trip_id, sha256(key.encode()).digest()))
                cur.execute("INSERT INTO trip_plan.days(id,trip_id,position,day_date) VALUES (%s,%s,0,%s)", (day_id, trip_id, start_date))
                for index, section in enumerate(STANDARD_SECTIONS):
                    cur.execute("INSERT INTO trip_plan.sections(trip_id,section_key,position) VALUES (%s,%s,%s)", (trip_id, section, index))
                result = self._snapshot(cur, trip_id, (owner_id, title.strip(), mode, revision), "owner")
                # Only creation/rotation may return the raw token, and only once.
                result["trip"]["shareKey"] = key
                return result

    def get_trip(self, trip_id, user_id=None, view_key=None):
        trip_id = _uuid(trip_id)
        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                row, role = self._locked_trip(cur, trip_id, user_id, view_key)
                return self._snapshot(cur, trip_id, row, role, user_id)

    def verify_view_key(self, trip_id, view_key):
        """Validate only the share key, even if the caller is an owner."""
        trip_id = _uuid(trip_id)
        with closing(self._connect()) as conn, conn.transaction(), conn.cursor() as cur:
            self._locked_trip(cur, trip_id, None, view_key)

    def rotate_share(self, trip_id, user_id, revision):
        trip_id = _uuid(trip_id)
        key = secrets.token_urlsafe(32)
        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                row, role = self._locked_trip(cur, trip_id, user_id, write=True)
                if role != "owner":
                    raise Forbidden()
                if row[3] != revision:
                    raise RevisionConflict()
                # Snapshot first: an unsupported trip must not rotate the link
                # without returning the new key to the caller.
                result = self._snapshot(cur, trip_id, row, role)
                cur.execute("INSERT INTO trip_plan.view_links(trip_id,token_sha256) VALUES (%s,%s) ON CONFLICT (trip_id) DO UPDATE SET token_sha256=EXCLUDED.token_sha256, rotated_at=now()", (trip_id, sha256(key.encode()).digest()))
                cur.execute("SELECT trip_plan.claim_trip_revision(%s,%s)", (trip_id, revision))
                result["trip"]["revision"] = cur.fetchone()[0]
                result["trip"]["shareKey"] = key
                return result

    def save_trip(self, trip_id, user_id, revision, content):
        """Atomically replace trip content while preserving server-owned votes.

        Caller must authenticate user_id before entry. The trip lock is acquired
        before authorization, and every failure rolls back the whole transaction.
        """
        import json
        trip_id = _uuid(trip_id)
        if not isinstance(content, dict):
            raise ValueError('Invalid trip content')
        if content.get('id') is not None and _uuid(content['id']) != trip_id:
            raise ValueError('Trip identity mismatch')
        required = ('days', 'people', 'expenses', 'hotels', 'transit', 'rentalVehicles', 'customSections', 'sectionOrder')
        if any(not isinstance(content.get(key), list) for key in required) or not isinstance(content.get('columns'), dict) or not isinstance(content.get('votes', {}), dict):
            raise ValueError('Trip document is incomplete')
        title, mode = content.get('title'), content.get('mode')
        if not isinstance(title, str) or not 1 <= len(title.strip()) <= 100 or mode not in ('parts', 'hourly'):
            raise ValueError('Invalid trip title or schedule mode')
        order, custom_sections = content['sectionOrder'], content['customSections']
        if any(not isinstance(k, str) for k in order) or len(set(order)) != len(order) or 'itinerary' not in order:
            raise ValueError('Invalid section order')
        if any(not isinstance(section, dict) or not isinstance(section.get('id'), str) for section in custom_sections):
            raise ValueError('Invalid custom section')
        custom_map = {s['id']: s for s in custom_sections}
        if len(custom_map) != len(custom_sections) or set(order) != set(k for k in order if k in STANDARD_SECTIONS) | set(custom_map):
            raise ValueError('Invalid section identities')
        if any(key in STANDARD_SECTIONS or key == 'rentalVehicles' for key in custom_map):
            raise ValueError('Invalid custom section identity')
        allowed_columns = set(order) | {'rentalVehicles'}
        if any(key not in allowed_columns or not isinstance(value, list) for key, value in content['columns'].items()):
            raise ValueError('Invalid column definitions')
        if 'transit' not in order and (content['transit'] or content['rentalVehicles'] or content['columns'].get('rentalVehicles')):
            raise ValueError('Removed transit section has content')
        check_ins = content.get('checkIns', [])
        food_places = content.get('foodPlaces', [])
        if not isinstance(check_ins, list) or not isinstance(food_places, list):
            raise ValueError('Invalid favourite rows')
        if 'favourite' not in order and (check_ins or food_places or content['columns'].get('favourite')):
            raise ValueError('Removed section has content')
        if content['columns'].get('favourite'):
            raise ValueError('Invalid column definitions')
        for section, field in (('people', 'people'), ('expenses', 'expenses'), ('hotel', 'hotels')):
            if section not in order and content[field]:
                raise ValueError('Removed section has content')
        if len(json.dumps(content, ensure_ascii=False)) > 5_000_000:
            raise ValueError('Trip document too large')

        def string(value, maximum=None, required=False):
            if not isinstance(value, str) or (required and not value.strip()) or (maximum is not None and len(value) > maximum):
                raise ValueError('Invalid text field')
            return value

        def obj(value):
            if not isinstance(value, dict) or any(not isinstance(k, str) or not isinstance(v, str) for k, v in value.items()):
                raise ValueError('Invalid custom values')
            return json.dumps(value, ensure_ascii=False)

        def record_id(value):
            try:
                return str(UUID(str(value)))
            except (ValueError, TypeError, AttributeError):
                raise ValueError('Invalid row identity') from None

        def optional_date(value):
            if value is None or value == '':
                return None
            if not isinstance(value, str) or len(value) != 10:
                raise ValueError('Invalid date')
            try:
                return date.fromisoformat(value)
            except (TypeError, ValueError):
                raise ValueError('Invalid date') from None

        def optional_time(value):
            if value is None or value == '':
                return None
            import re
            if not isinstance(value, str) or not re.fullmatch(r'(?:[01][0-9]|2[0-3]):[0-5][0-9]', value):
                raise ValueError('Invalid time')
            return value

        def money(value, zero=False):
            if isinstance(value, bool) or not isinstance(value, int) or not (0 if zero else 1) <= value <= 9007199254740991:
                raise ValueError('Invalid money amount')
            return value

        def maps_url(value):
            from urllib.parse import urlsplit
            value = string(value, 2048)
            if not value:
                return value
            try:
                parsed = urlsplit(value)
                host = parsed.hostname
                allowed = host in ('maps.google.com', 'maps.app.goo.gl') or (host in ('google.com','www.google.com','www.google.com.vn','goo.gl') and (parsed.path == '/maps' or parsed.path.startswith('/maps/')))
                if parsed.scheme != 'https' or not allowed or parsed.username or parsed.password:
                    raise ValueError('Invalid Maps URL')
                _ = parsed.port
            except ValueError:
                raise ValueError('Invalid Maps URL') from None
            return value

        def optional_coord(value, kind):
            if value is None or value == '':
                return None
            try:
                number = float(value)
            except (TypeError, ValueError):
                raise ValueError('Invalid pin') from None
            if kind == 'lat' and not -90 <= number <= 90:
                raise ValueError('Invalid pin')
            if kind == 'lng' and not -180 <= number <= 180:
                raise ValueError('Invalid pin')
            return number

        def pin_fields(item, previous=None):
            previous = previous or {}
            if 'lat' not in item and 'lng' not in item and 'map' not in item:
                return previous.get('lat'), previous.get('lng'), previous.get('map') or ''
            lat = optional_coord(item.get('lat'), 'lat')
            lng = optional_coord(item.get('lng'), 'lng')
            if (lat is None) != (lng is None):
                raise ValueError('Invalid pin')
            maps = maps_url(item.get('map', ''))
            return lat, lng, maps

        def image_id(value):
            if value is None:
                return None
            if not isinstance(value, dict):
                raise ValueError('Invalid image reference')
            return record_id(value.get('id'))

        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                row, role = self._locked_trip(cur, trip_id, user_id, write=True)
                if role not in ('owner', 'editor'):
                    raise Forbidden()
                if row[3] != revision:
                    raise RevisionConflict()
                # Older clients do not send check-in locations; retain them by id.
                cur.execute('SELECT id,location FROM trip_plan.check_ins WHERE trip_id=%s', (trip_id,))
                old_checkin_locations = {str(cid): location for cid, location in cur.fetchall()}
                cur.execute('SELECT id,lat,lng,map_url FROM trip_plan.activities WHERE trip_id=%s', (trip_id,))
                old_activity_pins = {str(aid): {'lat': lat, 'lng': lng, 'map': maps or ''} for aid, lat, lng, maps in cur.fetchall()}
                cur.execute('SELECT id,lat,lng,map_url FROM trip_plan.hotels WHERE trip_id=%s', (trip_id,))
                old_hotel_pins = {str(hid): {'lat': lat, 'lng': lng, 'map': maps or ''} for hid, lat, lng, maps in cur.fetchall()}
                cur.execute('SELECT check_in_id,asset_id FROM trip_plan.check_in_photos WHERE trip_id=%s ORDER BY position', (trip_id,))
                old_checkin_photos = {}
                for checkin_id, asset_id in cur.fetchall():
                    old_checkin_photos.setdefault(str(checkin_id), []).append({'id': str(asset_id)})
                # Capture previously referenced objects, without touching pending uploads.
                cur.execute('''SELECT asset_id FROM trip_plan.trip_covers WHERE trip_id=%s
                    UNION SELECT receipt_asset_id FROM trip_plan.expenses WHERE trip_id=%s AND receipt_asset_id IS NOT NULL
                    UNION SELECT asset_id FROM trip_plan.hotel_photos WHERE trip_id=%s
                    UNION SELECT asset_id FROM trip_plan.food_place_photos WHERE trip_id=%s
                    UNION SELECT asset_id FROM trip_plan.check_in_photos WHERE trip_id=%s''', (trip_id, trip_id, trip_id, trip_id, trip_id))
                old_assets = {str(aid) for (aid,) in cur.fetchall()}
                cur.execute('SELECT id FROM trip_plan.assets WHERE trip_id=%s', (trip_id,))
                available_assets = {str(aid) for (aid,) in cur.fetchall()}
                cur.execute('SELECT initial_amount FROM trip_plan.funds WHERE trip_id=%s', (trip_id,))
                current_fund = cur.fetchone()
                cur.execute("SELECT to_regclass('trip_plan.trip_settlement') IS NOT NULL")
                settlement_available = cur.fetchone()[0]
                if settlement_available:
                    cur.execute('SELECT content FROM trip_plan.trip_settlement WHERE trip_id=%s', (trip_id,))
                    previous_settlement = cur.fetchone()
                else:
                    previous_settlement = None
                    if content.get('settlement') is not None:
                        raise ValueError('Settlement storage is not available; database migration is required')
                if previous_settlement:
                    cur.execute('SELECT id FROM trip_plan.people WHERE trip_id=%s', (trip_id,))
                    old_people = [str(item[0]) for item in cur.fetchall()]
                    cur.execute('SELECT id FROM trip_plan.expenses WHERE trip_id=%s', (trip_id,))
                    old_expenses = [str(item[0]) for item in cur.fetchall()]
                    validate_member_replacement(previous_settlement[0], old_people,
                                                [str(item.get('id')) for item in content['people'] if isinstance(item, dict)], old_expenses,
                                                [str(item.get('id')) for item in content['expenses'] if isinstance(item, dict)])
                settlement = validate_settlement(content.get('settlement'), previous_settlement[0] if previous_settlement else None,
                                                 [item.get('id') for item in content['expenses'] if isinstance(item, dict)],
                                                 [item.get('id') for item in content['people'] if isinstance(item, dict)])
                cur.execute('SELECT id,amount,contribution_date FROM trip_plan.fund_additions WHERE trip_id=%s ORDER BY position', (trip_id,))
                old_additions = [(str(aid), amount, added_date) for aid, amount, added_date in cur.fetchall()]
                fund = content.get('fund')
                if current_fund and not isinstance(fund, dict):
                    raise ValueError('Existing fund cannot be removed')
                if fund is not None:
                    if not isinstance(fund, dict) or not isinstance(fund.get('contributions'), list):
                        raise ValueError('Invalid fund')
                    initial = money(fund.get('initial'), True)
                    old_dates = {aid: added_date for aid, _, added_date in old_additions}
                    additions = [(record_id(item.get('id')), money(item.get('amount')), optional_date(item['date']) if 'date' in item else old_dates.get(record_id(item.get('id')))) for item in fund['contributions'] if isinstance(item, dict)]
                    if len(additions) != len(fund['contributions']):
                        raise ValueError('Existing fund additions cannot be removed or reordered')
                else:
                    additions = []
                validate_contribution_removals(previous_settlement[0] if previous_settlement else None, settlement,
                                               current_fund[0] if current_fund else 0, initial if fund is not None else 0,
                                               old_additions, additions)
                validate_fund_contributions(settlement, initial if fund is not None else 0, additions)
                referenced_assets = set()
                def image(value):
                    value = image_id(value)
                    if value:
                        if value not in available_assets:
                            raise ValueError('Image does not belong to trip')
                        referenced_assets.add(value)
                    return value
                # Validate image ownership before removing any associations.
                cover = image(content.get('coverImage'))
                for item in content['expenses']:
                    if not isinstance(item, dict): raise ValueError('Invalid expense')
                    image(item.get('bill'))
                for hotel in content['hotels']:
                    if not isinstance(hotel, dict) or not isinstance(hotel.get('photos', []), list): raise ValueError('Invalid hotel')
                    for photo in hotel.get('photos', []): image(photo)
                for place in food_places:
                    if not isinstance(place, dict) or not isinstance(place.get('photos', []), list): raise ValueError('Invalid food place')
                    for photo in place.get('photos', []): image(photo)
                for place in check_ins:
                    if not isinstance(place, dict): raise ValueError('Invalid check-in')
                    photos = place.get('photos', old_checkin_photos.get(record_id(place.get('id')), []))
                    if not isinstance(photos, list): raise ValueError('Invalid check-in photos')
                    for photo in photos: image(photo)
                cur.execute('SELECT id,expense_time FROM trip_plan.expenses WHERE trip_id=%s', (trip_id,))
                expense_times = {str(row_id): value for row_id, value in cur.fetchall()}
                cur.execute('SELECT id,name,arrival_date FROM trip_plan.transit WHERE trip_id=%s', (trip_id,))
                transit_existing = {str(row_id): (name, arrival_date.isoformat() if arrival_date else '') for row_id, name, arrival_date in cur.fetchall()}
                cur.execute('SELECT trip_plan.claim_trip_revision(%s,%s)', (trip_id, revision))
                next_revision = cur.fetchone()[0]
                cur.execute('UPDATE trip_plan.trips SET title=%s,schedule_mode=%s WHERE id=%s', (title.strip(), mode, trip_id))
                for table in ('trip_covers', 'days', 'people', 'expenses', 'hotels', 'food_place_photos', 'food_places', 'check_in_photos', 'check_ins', 'transit', 'rental_vehicles', 'sections'):
                    cur.execute(f'DELETE FROM trip_plan.{table} WHERE trip_id=%s', (trip_id,))
                section_ids = {}
                for position, key in enumerate(order + (['rentalVehicles'] if content['columns'].get('rentalVehicles') else [])):
                    custom = key in custom_map
                    name = string(custom_map[key].get('name'), 60, True) if custom else ''
                    sid = uuid4(); section_ids[key] = sid
                    cur.execute('INSERT INTO trip_plan.sections(id,trip_id,section_key,name,position,is_custom) VALUES (%s,%s,%s,%s,%s,%s)', (sid,trip_id,key,name,position,custom))
                column_ids = {}
                for section, cols in content['columns'].items():
                    if cols and section not in section_ids: raise ValueError('Unknown column section')
                    for pos, col in enumerate(cols):
                        if not isinstance(col, dict): raise ValueError('Invalid column')
                        cid, kind = record_id(col.get('id')), col.get('type')
                        if kind not in ('text','time','selection','location') or cid in column_ids: raise ValueError('Invalid column')
                        choices = col.get('choices', [])
                        if not isinstance(choices, list) or any(not isinstance(c, str) for c in choices): raise ValueError('Invalid choices')
                        column_ids[cid] = (section, kind, choices)
                        cur.execute('INSERT INTO trip_plan.custom_columns(id,trip_id,section_id,position,name,kind,choices) VALUES (%s,%s,%s,%s,%s,%s,%s::jsonb)', (cid,trip_id,section_ids[section],pos,string(col.get('name'),40,True),kind,json.dumps(choices,ensure_ascii=False)))
                def values(item, section):
                    data = item.get('values', {})
                    obj(data)
                    for key, value in data.items():
                        if key not in column_ids or column_ids[key][0] != section: raise ValueError('Invalid custom column reference')
                        if column_ids[key][1] == 'selection' and value and value not in column_ids[key][2]: raise ValueError('Invalid selection')
                    return json.dumps(data,ensure_ascii=False)
                for key, section in custom_map.items():
                    if not isinstance(section.get('rows'), list): raise ValueError('Invalid custom rows')
                    for pos, item in enumerate(section['rows']):
                        cur.execute('INSERT INTO trip_plan.custom_rows(id,trip_id,section_id,position,name,custom_values) VALUES (%s,%s,%s,%s,%s,%s::jsonb)', (record_id(item['id']),trip_id,section_ids[key],pos,string(item.get('name',''),120),values(item,key)))
                activity_ids = set()
                for pos, day in enumerate(content['days']):
                    did = record_id(day['id']); cur.execute('INSERT INTO trip_plan.days(id,trip_id,position,day_date) VALUES (%s,%s,%s,%s)', (did,trip_id,pos,optional_date(day.get('date'))))
                    if not isinstance(day.get('activities'),list): raise ValueError('Invalid activities')
                    for a_pos, item in enumerate(day['activities']):
                        part=item.get('part','Morning')
                        if part not in ('Morning','Afternoon','Night'): raise ValueError('Invalid activity part')
                        aid = record_id(item['id'])
                        activity_ids.add(aid)
                        lat, lng, maps = pin_fields(item, old_activity_pins.get(str(aid)))
                        cur.execute('INSERT INTO trip_plan.activities(id,trip_id,day_id,position,part,name,detail,location,map_url,start_time,note,custom_values,lat,lng) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s,%s)', (aid,trip_id,did,a_pos,part,string(item.get('name'),120,True),string(item.get('detail',''),160),string(item.get('location',''),160),maps,optional_time(item.get('time')),string(item.get('note','')),values(item,'itinerary'),lat,lng))
                for pos,item in enumerate(content['people']):
                    cur.execute('INSERT INTO trip_plan.people(id,trip_id,position,name,phone,custom_values) VALUES (%s,%s,%s,%s,%s,%s::jsonb)', (record_id(item['id']),trip_id,pos,string(item.get('name'),120,True),string(item.get('phone',''),40),values(item,'people')))
                for pos,item in enumerate(content['expenses']):
                    expense_time = optional_time(item['time']) if 'time' in item else expense_times.get(record_id(item['id']))
                    activity_id = None
                    if item.get('activityId'):
                        activity_id = record_id(item.get('activityId'))
                        if activity_id not in activity_ids:
                            raise ValueError('Invalid activity')
                    cur.execute('INSERT INTO trip_plan.expenses(id,trip_id,position,name,amount,payer,expense_date,expense_time,notes,receipt_asset_id,custom_values,activity_id) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb,%s)', (record_id(item['id']),trip_id,pos,string(item.get('name'),120,True),money(item.get('amount')),string(item.get('payer'),120,True),optional_date(item.get('date')),expense_time,string(item.get('notes',''),500),image(item.get('bill')),values(item,'expenses'),activity_id))
                hotel_ids = set()
                for pos,item in enumerate(content['hotels']):
                    hid=record_id(item['id']); hotel_ids.add(hid)
                    lat, lng, maps = pin_fields(item, old_hotel_pins.get(str(hid)))
                    cur.execute('INSERT INTO trip_plan.hotels(id,trip_id,position,name,location,phone,custom_values,map_url,lat,lng) VALUES (%s,%s,%s,%s,%s,%s,%s::jsonb,%s,%s,%s)', (hid,trip_id,pos,string(item.get('name'),120,True),string(item.get('location'),160,True),string(item.get('phone',''),40),values(item,'hotel'),maps,lat,lng))
                    for photo_pos,photo in enumerate(item.get('photos',[])):
                        cur.execute('INSERT INTO trip_plan.hotel_photos(trip_id,hotel_id,asset_id,position) VALUES (%s,%s,%s,%s)', (trip_id,hid,image(photo),photo_pos))
                def trimmed(value, maximum, required=False):
                    text = string(value if value is not None else '', None, False).strip()
                    if (required and not text) or len(text) > maximum:
                        raise ValueError('Invalid text field')
                    return text
                for pos, item in enumerate(check_ins):
                    if not isinstance(item, dict): raise ValueError('Invalid check-in')
                    checkin_id = record_id(item.get('id'))
                    location = item.get('location', old_checkin_locations.get(str(checkin_id), ''))
                    cur.execute('INSERT INTO trip_plan.check_ins(id,trip_id,position,place,location,fee) VALUES (%s,%s,%s,%s,%s,%s)', (checkin_id, trip_id, pos, trimmed(item.get('place'), 160, True), trimmed(location, 160), trimmed(item.get('fee', ''), 160)))
                    for photo_pos, photo in enumerate(item.get('photos', old_checkin_photos.get(str(checkin_id), []))):
                        cur.execute('INSERT INTO trip_plan.check_in_photos(trip_id,check_in_id,asset_id,position) VALUES (%s,%s,%s,%s)', (trip_id, checkin_id, image(photo), photo_pos))
                for pos, item in enumerate(food_places):
                    if not isinstance(item, dict) or not isinstance(item.get('eaten', False), bool): raise ValueError('Invalid food place')
                    fid = record_id(item.get('id'))
                    cur.execute('INSERT INTO trip_plan.food_places(id,trip_id,position,name,location,price_text,hours,eaten) VALUES (%s,%s,%s,%s,%s,%s,%s,%s)', (fid, trip_id, pos, trimmed(item.get('name'), 120, True), trimmed(item.get('location', ''), 160), trimmed(item.get('priceText', ''), 160), trimmed(item.get('hours', ''), 160), item.get('eaten', False)))
                    for photo_pos, photo in enumerate(item.get('photos', [])):
                        cur.execute('INSERT INTO trip_plan.food_place_photos(trip_id,food_place_id,asset_id,position) VALUES (%s,%s,%s,%s)', (trip_id, fid, image(photo), photo_pos))
                for pos,item in enumerate(content['transit']):
                    start=optional_time(item.get('start'))
                    if not start or item.get('mode') not in ('Plane','Car'): raise ValueError('Invalid transit')
                    transit_id = record_id(item['id'])
                    previous_name, previous_arrival_date = transit_existing.get(transit_id, ('', ''))
                    cur.execute('INSERT INTO trip_plan.transit(id,trip_id,position,name,mode,start_time,arrival_time,arrival_date,pickup,phone,transit_date,custom_values) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)', (transit_id,trip_id,pos,string(item.get('name', previous_name),120),item['mode'],start,optional_time(item.get('arrival')),optional_date(item.get('arrivalDate', previous_arrival_date)),string(item.get('pickup'),160,True),string(item.get('phone',''),40),optional_date(item.get('date')),values(item,'transit')))
                for pos,item in enumerate(content['rentalVehicles']):
                    cur.execute('INSERT INTO trip_plan.rental_vehicles(id,trip_id,position,name,phone,location,pickup_date,return_date,custom_values) VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s::jsonb)', (record_id(item['id']),trip_id,pos,string(item.get('name'),120,True),string(item.get('phone',''),40),string(item.get('location',''),160),optional_date(item.get('pickupDate')),optional_date(item.get('returnDate')),values(item,'rentalVehicles')))
                if cover: cur.execute('INSERT INTO trip_plan.trip_covers(trip_id,asset_id) VALUES (%s,%s)', (trip_id,cover))
                if fund is not None and not current_fund:
                    cur.execute('INSERT INTO trip_plan.funds(trip_id,initial_amount) VALUES (%s,%s)', (trip_id,initial))
                elif fund is not None:
                    cur.execute('UPDATE trip_plan.funds SET initial_amount=%s WHERE trip_id=%s', (initial, trip_id))
                old_ids = {item[0] for item in old_additions}
                new_ids = {item[0] for item in additions}
                for aid in old_ids - new_ids:
                    cur.execute('DELETE FROM trip_plan.fund_additions WHERE trip_id=%s AND id=%s', (trip_id, aid))
                for pos, (aid, amount, added_date) in enumerate(additions):
                    if aid in old_ids:
                        cur.execute('UPDATE trip_plan.fund_additions SET position=%s,amount=%s,contribution_date=%s WHERE trip_id=%s AND id=%s', (pos, amount, added_date, trip_id, aid))
                    else:
                        cur.execute('INSERT INTO trip_plan.fund_additions(id,trip_id,position,amount,contribution_date) VALUES (%s,%s,%s,%s,%s)', (aid,trip_id,pos,amount,added_date))
                if settlement is not None:
                    cur.execute('INSERT INTO trip_plan.trip_settlement(trip_id,content) VALUES (%s,%s::jsonb) ON CONFLICT (trip_id) DO UPDATE SET content=excluded.content', (trip_id,json.dumps(settlement,ensure_ascii=False)))
                for aid in old_assets - referenced_assets:
                    cur.execute('DELETE FROM trip_plan.assets WHERE trip_id=%s AND id=%s', (trip_id,aid))
                return self._snapshot(cur, trip_id, (row[0],title.strip(),mode,next_revision),role,user_id)

    def delete_trip(self, trip_id, user_id, revision):
        trip_id = _uuid(trip_id)
        with closing(self._connect()) as conn, conn.transaction():
            with conn.cursor() as cur:
                row, role = self._locked_trip(cur, trip_id, user_id, write=True)
                if role != "owner":
                    raise Forbidden()
                if row[3] != revision:
                    raise RevisionConflict()
                # Break asset references before cascading trip deletion; the
                # asset trigger queues each object for storage cleanup.
                cur.execute("DELETE FROM trip_plan.hotel_photos WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.food_place_photos WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.check_in_photos WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.trip_covers WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.expenses WHERE trip_id=%s", (trip_id,))
                cur.execute("DELETE FROM trip_plan.trips WHERE id=%s", (trip_id,))
