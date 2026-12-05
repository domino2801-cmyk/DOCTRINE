-- Ajoute individuellement les supports ODS absents de la bibliothèque partagée.
-- Met à jour les titres provisoires, retire ODS 9 et l'ancienne entrée dossier.
begin;

delete from public.guide_course_catalog
where drive_url = 'https://drive.google.com/drive/folders/1nRcJPLUcx1hUHnAcZFuvK3itVUS6tahz?usp=drive_link'
  and category = 'Supports ODS';

delete from public.guide_course_catalog
where category = 'Supports ODS'
  and position('1JBJ-PRvb5eD3nOGnndBORJwwa8bSLcIV' in drive_url) > 0;

with seed(title, category, description, drive_id) as (values (
    'Plan de bataille ODS',
    'Supports ODS',
    'Document de préparation ODS.',
    '1jZWiIBCGWBr6aPqeQJA5JtbSP1Ft2HGc'
), (
    'Lettre de motivation ODS',
    'Supports ODS',
    'Document de préparation ODS.',
    '1Td7rw77CsqrZKBfTn0F-7VYh2z0azL_2'
), (
    'Réussir son oral',
    'Supports ODS',
    'Document de préparation ODS.',
    '1w_kogvkRaaZ2diQuM3Yoghpi8HZDxjKi'
), (
    'La recette de la note de synthèse',
    'Supports ODS',
    'Document de préparation ODS.',
    '1eRy37ljoEni6EXjKxhTMRRpVOu6BOEDi'
), (
    'Guide dossier RAEP',
    'Supports ODS',
    'Document de préparation ODS.',
    '1a_RIcjzUidgfT6p7xjLcxb29AoH8MVr6'
), (
    'Présentation du concours ODS',
    'Supports ODS',
    'Document de préparation ODS.',
    '1ituYNgHV0Q5bRJaoWEbUE2NGwK7ZOF7q'
), (
    'La note de synthèse',
    'Supports ODS',
    'Document de préparation ODS.',
    '19UwQbbviM068HEBdIu29F06kmy1PKpVx'
), (
    'Le CV',
    'Supports ODS',
    'Document de préparation ODS.',
    '1iHQ6__S6i23OIujctCNyBxfdQQQnWxNh'
)),
updated as (
    update public.guide_course_catalog existing
    set title = seed.title,
        category = seed.category,
        description = seed.description
    from seed
    where existing.category = 'Supports ODS'
      and position(seed.drive_id in existing.drive_url) > 0
    returning existing.id
)
insert into public.guide_course_catalog (title, category, description, drive_url)
select
    seed.title,
    seed.category,
    seed.description,
    'https://drive.google.com/open?id=' || seed.drive_id
from seed
where not exists (
    select 1
    from public.guide_course_catalog existing
    where position(seed.drive_id in existing.drive_url) > 0
);

commit;
