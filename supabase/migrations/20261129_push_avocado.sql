-- значок продуктов в уведомлениях: тележку плохо видно на тёмном экране
create or replace function public.push_emoji(icon text) returns text language sql immutable set search_path = '' as $$
  select coalesce('{"cart":"🥑","bank":"🏦","home":"🏠","health":"🏥","car":"🚕","card":"💳","eat":"🍔","sport":"🏋️","sofa":"🛋️","cloth":"👕","gift":"🎁","digital":"💻","family":"👪","care":"🛁","film":"🎬","study":"📚","coin":"🪙","wallet":"💰","pen":"✍️","basket":"🛍️","swap":"🔄","chart":"📈","user":"🤝","dollar":"💵"}'::jsonb ->> icon, '💳')
$$;
