-- Initial Supabase schema for single-clip prediction history.
-- Apply once to the intended Supabase project after reviewing the data-retention
-- and access decisions in REQUIREMENTS_AND_DATABASE.md.

create table if not exists public.predictions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users (id) on delete restrict,
    created_at timestamptz not null default now(),
    client_recorded_at timestamptz,
    label text,
    confidence real not null check (confidence >= 0 and confidence <= 1),
    detected boolean not null,
    should_alert boolean not null default false,
    model_version text not null,
    confidence_threshold real check (
        confidence_threshold is null
        or (confidence_threshold >= 0 and confidence_threshold <= 1)
    ),
    audio_storage_path text,
    audio_duration_seconds double precision check (
        audio_duration_seconds is null or audio_duration_seconds >= 0
    ),
    audio_mime_type text,
    audio_size_bytes bigint check (audio_size_bytes is null or audio_size_bytes >= 0),
    constraint predictions_audio_metadata_consistent check (
        audio_storage_path is not null
        or (audio_duration_seconds is null and audio_mime_type is null and audio_size_bytes is null)
    )
);

create index if not exists predictions_user_created_at_idx
    on public.predictions (user_id, created_at desc);

alter table public.predictions enable row level security;

-- Clients may read their own history. Inserts and deletes go through FastAPI so
-- the API can coordinate model output and removal of the matching audio object.
create policy "Users can read their own predictions"
    on public.predictions
    for select
    to authenticated
    using ((select auth.uid()) = user_id);

-- Create a private bucket for source recordings. FastAPI uses server-side
-- credentials for upload/delete; never put the service-role key in the app.
insert into storage.buckets (id, name, public)
values ('soundbeacon-audio', 'soundbeacon-audio', false)
on conflict (id) do update set public = false;

-- If the app accesses Storage directly, users may read only objects stored
-- under their own first-level user-ID folder. Upload/delete remain server-side.
create policy "Users can read their own SoundBeacon audio"
    on storage.objects
    for select
    to authenticated
    using (
        bucket_id = 'soundbeacon-audio'
        and (storage.foldername(name))[1] = (select auth.uid())::text
    );
