begin;

update public.ressources_drive
set ordre_affichage = case drive_id
        when '13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW' then 6
        when '1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh' then 7
        when '1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF' then 8
        when '1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn' then 9
    end
where concours = 'ODS'
  and module_num = 1
  and drive_id in (
      '13WNI9JfxZTtZ0AE1k6uaqQQIsbEDRHXW',
      '1_9yI8qvCOT6xFofyrCWRUKvf1sgTsLrh',
      '1ZaVtyi6G042KdD_7_vD0gmEbBZNi_IVF',
      '1ndU9gDQFI8JcTBsHR9gpZ1xY6dKx3Rgn'
  );

commit;
