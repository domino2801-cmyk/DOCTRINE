begin;

delete from public.ressources_drive
where concours = 'ODS'
  and module_num = 5
  and drive_id in (
      '18itzZiNOP8-fPvk_ThFAwk6b1Dj5lwLc',
      '1MVTOHVF2wUHUMttuqnL1xd2P17bRXo_R',
      '1Ed4yxZXyGLIGIKrp_SmECdfNYOCByx0Z',
      '1yOdtEbyWUpTiL6Yl8n4Oet-QIBlVTNpg'
  );

delete from public.doctrine_drive_resources
where drive_folder_id in (
    '18itzZiNOP8-fPvk_ThFAwk6b1Dj5lwLc',
    '1MVTOHVF2wUHUMttuqnL1xd2P17bRXo_R',
    '1Ed4yxZXyGLIGIKrp_SmECdfNYOCByx0Z',
    '1yOdtEbyWUpTiL6Yl8n4Oet-QIBlVTNpg'
);

notify pgrst, 'reload schema';
commit;
