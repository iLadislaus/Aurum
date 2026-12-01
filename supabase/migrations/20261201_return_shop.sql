-- Возврат: магазин, из покупки которого его вычитать (выбран вручную в карточке операции)
alter table public.transactions add column if not exists return_shop text;
comment on column public.transactions.return_shop is 'Возврат: магазин, из покупки которого его вычитать (выбран вручную)';
