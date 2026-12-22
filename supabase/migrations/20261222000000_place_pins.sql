-- Confirmed itinerary and hotel pins (lat/lng + Google HTTPS map URL).
alter table trip_plan.activities
  add column if not exists lat double precision,
  add column if not exists lng double precision;

alter table trip_plan.activities
  drop constraint if exists activities_pin_check;
alter table trip_plan.activities
  add constraint activities_pin_check check (
    (lat is null and lng is null)
    or (lat is not null and lng is not null and lat between -90 and 90 and lng between -180 and 180)
  );

alter table trip_plan.hotels
  add column if not exists map_url text not null default '',
  add column if not exists lat double precision,
  add column if not exists lng double precision;

alter table trip_plan.hotels
  drop constraint if exists hotels_pin_check;
alter table trip_plan.hotels
  add constraint hotels_pin_check check (
    (lat is null and lng is null)
    or (lat is not null and lng is not null and lat between -90 and 90 and lng between -180 and 180)
  );
