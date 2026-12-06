-- Dossiers d'exercices ODS : réutilisation des 16 dossiers BM4.
-- Ajout par un compte Officier Guide : rôle guide/officier_guide ET profiles.speciality = OG.
-- Le déclencheur inscrit automatiquement chaque nouveau dossier dans la liste blanche Drive.
begin;
create table if not exists public.ods_exercise_folders (
    id uuid primary key default gen_random_uuid(),
    folder_number integer,
    title text not null check (length(btrim(title)) between 2 and 180),
    description text not null default '',
    drive_folder_id text not null unique check (drive_folder_id ~ '^[A-Za-z0-9_-]{10,80}$'),
    is_published boolean not null default true,
    created_by uuid default auth.uid() references auth.users(id) on delete set null,
    created_at timestamptz not null default now(),
    constraint ods_exercise_folder_number_check check (folder_number is null or folder_number between 1 and 999)
);
create index if not exists ods_exercise_folders_order_idx
    on public.ods_exercise_folders (folder_number nulls last, created_at);
alter table public.ods_exercise_folders enable row level security;
revoke all on public.ods_exercise_folders from public, anon;
grant select, insert on public.ods_exercise_folders to authenticated;
drop policy if exists ods_exercise_folders_read on public.ods_exercise_folders;
create policy ods_exercise_folders_read on public.ods_exercise_folders
    for select to authenticated using (is_published or public.doctrine_is_admin() or public.doctrine_is_guide());
drop policy if exists ods_exercise_folders_guide_insert on public.ods_exercise_folders;
drop policy if exists ods_exercise_folders_admin_insert on public.ods_exercise_folders;
create policy ods_exercise_folders_admin_insert on public.ods_exercise_folders
    for insert to authenticated with check (public.doctrine_is_admin() and created_by = auth.uid());

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
create or replace function private.ods_register_exercise_drive_folder()
returns trigger language plpgsql security definer set search_path = ''
as $
begin
    if auth.uid() is null
       or new.created_by is distinct from auth.uid()
       or not public.doctrine_is_guide() then
        raise exception 'Ajout réservé aux Officiers Guides habilités.';
    end if;
    insert into public.doctrine_drive_resources (drive_folder_id, title, is_active, created_by)
    values (new.drive_folder_id, new.title, true, new.created_by)
    on conflict (drive_folder_id) do update
      set title = excluded.title, is_active = true, updated_at = now();
    return new;
end;
$;
revoke all on function private.ods_register_exercise_drive_folder() from public, anon, authenticated;
drop trigger if exists ods_register_exercise_drive_folder on public.ods_exercise_folders;
create trigger ods_register_exercise_drive_folder after insert on public.ods_exercise_folders
    for each row execute function private.ods_register_exercise_drive_folder();

insert into public.ods_exercise_folders (folder_number, title, drive_folder_id, is_published)
values
    (1, 'Vie et lumières', '1l6qZIdK6QVPHfVoGuCrkoJV5QGkVGcI_', true),
    (2, 'Poste de Cdt 7e BB', '1N2a49fE6JNu-59Hxa15Be99vr5BavI8E', true),
    (3, 'Armes Salle d’Honneur', '11dhk9Y611V1i3ChYOWRvx09-9SLilVnJ', true),
    (4, 'Thémis', '1qGUmuf4JsK-9TNmD7tAXyO2QEKDiE2ZW', true),
    (5, 'PMS Opérationnel', '12IBiJtiry-On0pON_0iuoJ59Pt_6AYS1', true),
    (6, 'SMA / Tir SMA', '1tBRI8hjbNM-eVAgjVb9LjNK3hSuyQyAA', true),
    (7, 'Toulaud Air Sport', '1vGE8GLEFHoX3_DjozDBR3x8ujArRV2a5', true),
    (8, 'Opération Sentinelle', '1drUZgFsAX7tRadB-FaxuDJ1EKXC9AonL', true),
    (9, 'ARMADA', '1Fn6pmTs981S3VrTwLtNCAj2j5_d7pDtH', true),
    (10, 'Infrastructures', '1_w3RI1xmAN0FCZeCEeVRXcRqvFi7ek_6', true),
    (11, 'Camp du Ruchard', '1-m1qvnV4JvY6gm-dIPYno5xA-Qfc04IG', true),
    (12, 'Service national', '1cSmdKJJnmXXekUfSfeZZQ_OqZ-L5stbB', true),
    (13, 'Désinformation / Complotisme', '1iNMbYPCNSgiVVr2kS1y6tufkgogeucIw', true),
    (14, 'Bègles-Moissac', '1l0UcOA2jECtTlVzTKjsolP_CFRw_dkSA', true),
    (15, 'MCO SCORPION / BITD', '1GVRpJ3TnpXSxBD9PLoUtaZ1A5BRsN-d_', true),
    (16, 'Sécurisation face à la menace drone', '13VVCZiKzxgW8Rldm1i2addC868scJELl', true)
on conflict (drive_folder_id) do update
set folder_number = excluded.folder_number, title = excluded.title, is_published = true;
comment on table public.ods_exercise_folders is
    'Dossiers documentaires ODS réutilisant les 16 dossiers BM4 ; ajout réservé aux administrateurs.';
commit;
