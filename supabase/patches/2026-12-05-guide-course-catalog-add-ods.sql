-- Ajoute le dossier des supports ODS à la bibliothèque partagée des Officiers Guides.
begin;

insert into public.guide_course_catalog (title, category, description, drive_url)
select
    seed.title,
    seed.category,
    seed.description,
    seed.drive_url
from (values (
    'Dossier des supports ODS',
    'Supports ODS',
    'Accès au dossier partagé des supports de préparation ODS.',
    'https://drive.google.com/drive/folders/1nRcJPLUcx1hUHnAcZFuvK3itVUS6tahz?usp=drive_link'
)) as seed(title, category, description, drive_url)
where not exists (
    select 1
    from public.guide_course_catalog existing
    where existing.drive_url = seed.drive_url
);

commit;
