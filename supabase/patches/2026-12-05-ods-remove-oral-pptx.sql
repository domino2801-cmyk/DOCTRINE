begin;

delete from public.ressources_drive
where concours = 'ODS'
  and module_num = 6
  and drive_id = '1w_kogvkRaaZ2diQuM3Yoghpi8HZDxjKi';

delete from public.doctrine_drive_resources
where drive_folder_id = '1w_kogvkRaaZ2diQuM3Yoghpi8HZDxjKi';

notify pgrst, 'reload schema';
commit;
