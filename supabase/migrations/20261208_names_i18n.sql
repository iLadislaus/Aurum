-- Многоязычность (RU/UK/EN): переводы названий категорий и счетов.
-- Колонка name не меняется: по ней приложение узнаёт особые категории (Uncategorized, Salary, Advance, FX income).
-- Приложение показывает names[язык], а если перевода нет — name. Monobank, Nana и Винь не переводятся.

alter table public.categories add column if not exists names jsonb;
alter table public.accounts add column if not exists names jsonb;

update public.categories set names = jsonb_build_object('ru', 'Продукты', 'uk', 'Продукти', 'en', 'Groceries') where id = 1;
update public.categories set names = jsonb_build_object('ru', 'Сбережения 🏦', 'uk', 'Заощадження 🏦', 'en', 'Savings 🏦') where id = 2;
update public.categories set names = jsonb_build_object('ru', 'Аренда 🏠', 'uk', 'Оренда 🏠', 'en', 'Rent 🏠') where id = 3;
update public.categories set names = jsonb_build_object('ru', 'Здоровье 🏥', 'uk', 'Здоров''я 🏥', 'en', 'Health 🏥') where id = 4;
update public.categories set names = jsonb_build_object('ru', 'Транспорт', 'uk', 'Транспорт', 'en', 'Transport') where id = 5;
update public.categories set names = jsonb_build_object('ru', 'Кредит', 'uk', 'Кредит', 'en', 'Credit') where id = 6;
update public.categories set names = jsonb_build_object('ru', 'Кафе и рестораны', 'uk', 'Кафе й ресторани', 'en', 'Eating out') where id = 7;
update public.categories set names = jsonb_build_object('ru', 'Спорт 🏋️', 'uk', 'Спорт 🏋️', 'en', 'Sport 🏋️') where id = 8;
update public.categories set names = jsonb_build_object('ru', 'Товары для дома', 'uk', 'Товари для дому', 'en', 'Home goods') where id = 9;
update public.categories set names = jsonb_build_object('ru', 'Одежда', 'uk', 'Одяг', 'en', 'Clothing') where id = 10;
update public.categories set names = jsonb_build_object('ru', 'Подарки', 'uk', 'Подарунки', 'en', 'Gifts') where id = 11;
update public.categories set names = jsonb_build_object('ru', 'Цифровое 💻', 'uk', 'Цифрове 💻', 'en', 'Digital 💻') where id = 12;
update public.categories set names = jsonb_build_object('ru', 'Забота о семье 👪', 'uk', 'Турбота про родину 👪', 'en', 'Family care 👪') where id = 13;
update public.categories set names = jsonb_build_object('ru', 'Уход за собой 🛁', 'uk', 'Догляд за собою 🛁', 'en', 'Self-care 🛁') where id = 14;
update public.categories set names = jsonb_build_object('ru', 'Развлечения 🎬', 'uk', 'Розваги 🎬', 'en', 'Entertainment 🎬') where id = 15;
update public.categories set names = jsonb_build_object('ru', 'Учёба', 'uk', 'Навчання', 'en', 'Study') where id = 16;
update public.categories set names = jsonb_build_object('ru', 'Без категории 🤷🏻‍♂️', 'uk', 'Без категорії 🤷🏻‍♂️', 'en', 'Uncategorized 🤷🏻‍♂️') where id = 17;
update public.categories set names = jsonb_build_object('ru', 'Зарплата 💰', 'uk', 'Зарплата 💰', 'en', 'Salary 💰') where id = 18;
update public.categories set names = jsonb_build_object('ru', 'Аванс 💳', 'uk', 'Аванс 💳', 'en', 'Advance 💳') where id = 19;
update public.categories set names = jsonb_build_object('ru', 'Фриланс', 'uk', 'Фриланс', 'en', 'Freelance') where id = 20;
update public.categories set names = jsonb_build_object('ru', 'Продажа 🛒', 'uk', 'Продаж 🛒', 'en', 'Sale 🛒') where id = 21;
update public.categories set names = jsonb_build_object('ru', 'Перевод с накопительного счёта 🔄', 'uk', 'Переказ з накопичувального рахунку 🔄', 'en', 'Transfer from savings account 🔄') where id = 22;
update public.categories set names = jsonb_build_object('ru', 'Дивиденды 📈', 'uk', 'Дивіденди 📈', 'en', 'Dividends 📈') where id = 23;
update public.categories set names = jsonb_build_object('ru', 'Подарки', 'uk', 'Подарунки', 'en', 'Gifts') where id = 24;
update public.categories set names = jsonb_build_object('ru', 'Корректировка баланса ❓', 'uk', 'Коригування балансу ❓', 'en', 'Balance correction ❓') where id = 25;
update public.categories set names = jsonb_build_object('ru', 'Возврат долга', 'uk', 'Повернення боргу', 'en', 'Debt repayment') where id = 26;
update public.categories set names = jsonb_build_object('ru', 'Заём', 'uk', 'Позика', 'en', 'Loan') where id = 27;
update public.categories set names = jsonb_build_object('ru', 'Валютный доход', 'uk', 'Валютний дохід', 'en', 'FX income') where id = 28;
update public.categories set names = jsonb_build_object('ru', 'Возврат долга', 'uk', 'Повернення боргу', 'en', 'Debt repayment') where id = 29;

update public.accounts set names = jsonb_build_object('ru', 'Кошелёк', 'uk', 'Гаманець', 'en', 'Wallet') where id = 2;
update public.accounts set names = jsonb_build_object('ru', 'Банк', 'uk', 'Банк', 'en', 'Bank') where id = 3;
update public.accounts set names = jsonb_build_object('ru', 'Здоровье и уход', 'uk', 'Здоров''я та догляд', 'en', 'Health and care') where id = 4;
update public.accounts set names = jsonb_build_object('ru', 'Обязательные', 'uk', 'Обов''язкові', 'en', 'Essentials') where id = 5;
update public.accounts set names = jsonb_build_object('ru', 'Транспорт', 'uk', 'Транспорт', 'en', 'Transport') where id = 6;
update public.accounts set names = jsonb_build_object('ru', 'Дом и техника', 'uk', 'Дім і техніка', 'en', 'Home and appliances') where id = 9;
update public.accounts set names = jsonb_build_object('ru', 'Личное', 'uk', 'Особисте', 'en', 'Personal') where id = 10;
update public.accounts set names = jsonb_build_object('ru', 'Семья и подарки', 'uk', 'Родина й подарунки', 'en', 'Family and gifts') where id = 13;
update public.accounts set names = jsonb_build_object('ru', 'Фонд', 'uk', 'Фонд', 'en', 'Fund') where id = 18;
update public.accounts set names = jsonb_build_object('ru', 'Инвестиции', 'uk', 'Інвестиції', 'en', 'Investment') where id = 19;
update public.accounts set names = jsonb_build_object('ru', 'Путешествия', 'uk', 'Подорожі', 'en', 'Travel') where id = 20;
update public.accounts set names = jsonb_build_object('ru', 'Фонд', 'uk', 'Фонд', 'en', 'Fund') where id = 27;
update public.accounts set names = jsonb_build_object('ru', 'Инвестиции', 'uk', 'Інвестиції', 'en', 'Investment') where id = 28;
update public.accounts set names = jsonb_build_object('ru', 'Путешествия', 'uk', 'Подорожі', 'en', 'Travel') where id = 29;
update public.accounts set names = jsonb_build_object('ru', 'Кошелёк N', 'uk', 'Гаманець N', 'en', 'Wallet N') where id = 36;
