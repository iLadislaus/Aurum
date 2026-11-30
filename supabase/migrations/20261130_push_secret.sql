-- прежний секрет попал в логи вместе с адресом запроса, поэтому заменён новым
update public.push_keys set hook_secret = replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') where id = 1;
