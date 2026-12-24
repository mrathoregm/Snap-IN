alter table public.chat_user_settings
  add column if not exists chat_wallpaper text not null default 'default',
  add column if not exists chat_theme text not null default 'default';

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'chat_user_settings_wallpaper_check') then
    alter table public.chat_user_settings
      add constraint chat_user_settings_wallpaper_check
      check (chat_wallpaper in ('default','aurora','midnight','sunset','forest','rose'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'chat_user_settings_theme_check') then
    alter table public.chat_user_settings
      add constraint chat_user_settings_theme_check
      check (chat_theme in ('default','emerald','ocean','violet','rose','amber'));
  end if;
end $$;
