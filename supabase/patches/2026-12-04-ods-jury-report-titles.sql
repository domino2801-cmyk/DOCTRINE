begin;

update public.ressources_drive
set titre = case drive_id
        when '13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW' then 'Rapport du jury ODS 2023'
        when '1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF' then 'Rapport du jury ODS 2025'
        when '1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh' then 'Rapport du jury ODS 2024'
        when '1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn' then 'Rapport du jury ODS 2026'
    end
where concours = 'ODS'
  and drive_id in (
      '13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW',
      '1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF',
      '1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh',
      '1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn'
  );

update public.doctrine_drive_resources
set title = case drive_folder_id
        when '13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW' then 'Rapport du jury ODS 2023'
        when '1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF' then 'Rapport du jury ODS 2025'
        when '1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh' then 'Rapport du jury ODS 2024'
        when '1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn' then 'Rapport du jury ODS 2026'
    end
where drive_folder_id in (
    '13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW',
    '1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF',
    '1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh',
    '1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn'
);

commit;
