begin;

alter table public.predictions
    add column is_correct boolean,
    add column correct_label text,
    add constraint predictions_correct_label_check check (
        correct_label in (
            'siren', 'fire_alarm', 'glass_breaking', 'baby_crying',
            'door_knock', 'doorbell', 'background'
        )
    );

-- Older Supabase projects may have granted table-wide UPDATE by default.
revoke update on table public.predictions from public, anon, authenticated;
grant update (is_correct, correct_label) on table public.predictions to authenticated;

create policy "Users can update feedback for their own predictions"
    on public.predictions
    for update
    to authenticated
    using ((select auth.uid()) = user_id)
    with check ((select auth.uid()) = user_id);

commit;
