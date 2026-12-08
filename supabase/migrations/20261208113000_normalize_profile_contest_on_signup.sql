-- Normalise le concours transmis à l'inscription avant toute insertion dans profiles.
-- La contrainte profiles_concours_check reste active et continue de rejeter les valeurs inconnues.
begin;

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  insert into public.profiles (
    id,
    email,
    name,
    speciality,
    role,
    pseudo,
    concours
  )
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'name', ''),
    nullif(new.raw_user_meta_data ->> 'specialty', ''),
    'user',
    nullif(new.raw_user_meta_data ->> 'pseudo', ''),
    coalesce(
      nullif(upper(trim(new.raw_user_meta_data ->> 'concours')), ''),
      'BM4'
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$function$;

commit;
