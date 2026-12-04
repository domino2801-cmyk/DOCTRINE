-- Remplace les cinq anciens documents de présentation ODS par un document unique.
begin;

delete from public.ressources_drive
where concours = 'ODS'
  and module_num = 1
  and drive_id in (
    '1KF34njOOsDFRuc0KBaFRVQzLGOTQMDdL',
    '1-cT8tjGjdFZa6EWRsKCu7zjc5obMdQqZ',
    '1y7sNBP-E6tmiXxUMcQgfM7IAPrDMfTK2',
    '1wZVzCIhbZwHpjEoaibBkd_VenEKslA1X',
    '1784I6_EHxONpKuYseoR5eHOiV1IIonNz'
  );

delete from public.doctrine_drive_resources
where drive_folder_id in (
  '1KF34njOOsDFRuc0KBaFRVQzLGOTQMDdL',
  '1-cT8tjGjdFZa6EWRsKCu7zjc5obMdQqZ',
  '1y7sNBP-E6tmiXxUMcQgfM7IAPrDMfTK2',
  '1wZVzCIhbZwHpjEoaibBkd_VenEKslA1X',
  '1784I6_EHxONpKuYseoR5eHOiV1IIonNz'
);

insert into public.doctrine_drive_resources (drive_folder_id, title, is_active)
values ('1-Tk4g_heE2m8Cm_AEIa8ju3CaDnj_zLB', 'Document ODS', true)
on conflict (drive_folder_id) do update
set title = excluded.title,
    is_active = true,
    updated_at = now();

notify pgrst, 'reload schema';
commit;
