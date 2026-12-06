<script>
  import Screen from '../lib/Screen.svelte';
  import Icon from '../lib/Icon.svelte';
  import { sb } from '../lib/supabase.js';
  import { openAnalytics } from '../lib/analytics.svelte.js';
  import { bg } from '../lib/budget.svelte.js';
  import { openMono } from '../lib/monowin.svelte.js';
  import { openRules, openNewRule } from '../lib/rules.svelte.js';
  import { refresh } from '../lib/cache.svelte.js';
  import { loadRules, loadCategories } from '../lib/data.js';
  import OpAvatar from '../lib/OpAvatar.svelte';
  import { openLogos } from '../lib/logoswin.svelte.js';
  import { openNotify } from '../lib/notifywin.svelte.js';
  import { openApps } from '../lib/appswin.svelte.js';
  import { peek } from '../lib/cache.svelte.js';
  import { view } from '../lib/desktop.svelte.js';

  let rules = $state(null), mono = $state(''), apps = $state(0);

  const ago = (iso) => {
    const d = Math.round((Date.now() - new Date(iso)) / 3600000);
    return d < 1 ? 'только что' : d < 24 ? `${d} ч назад` : `${Math.round(d / 24)} дн. назад`;
  };

  $effect(() => {
    sb.from('rules').select('id', { count: 'exact', head: true }).then((r) => { if (r.count != null) rules = r.count; });
    sb.from('transactions').select('date').not('mono_op_id', 'is', null).order('date', { ascending: false }).limit(1)
      .then((r) => { if (r.data?.[0]) mono = 'последняя операция ' + ago(r.data[0].date); });
    sb.from('app_links').select('id', { count: 'exact', head: true }).eq('status', 'active').then((r) => { if (r.count != null) apps = r.count; });
  });

  // после правок в окне «Правила» счётчик берётся из свежего списка
  const ruleCount = $derived(peek('rules')?.list.length ?? rules);

  // компьютер: справа таблица правил, как в макете
  $effect(() => { if (view.desktop) { refresh('rules', loadRules).catch(() => {}); refresh('cats', loadCategories).catch(() => {}); } });
  const KIND = { EXPENSE: 'Расход', INCOME: 'Доход', RETURN: 'Возврат', TRANSFER: 'Перевод' };
  const byCat = $derived(new Map((peek('cats')?.list ?? []).map((c) => [c.id, c])));
  const rlist = $derived(peek('rules')?.list ?? null);
  const target = (r) => (r.action === 'TRANSFER' ? [r.from, r.to].filter(Boolean).join(' → ') || 'перевод' : byCat.get(r.catId)?.name ?? 'без категории');
</script>

<Screen title="Ещё">
  <div class:dm={view.desktop}>
  <div class="lc">
  <div class="grp rise" style="--i:1">
    <!-- на десктопе «Аналитика» есть в боковом меню -->
    {#if !view.desktop}<button class="it" onclick={() => openAnalytics(bg.ym)}>
      <span class="ic"><Icon name="chart" size={17} /></span>
      <span class="m"><b>Аналитика</b><small>финансовый отчёт и выгрузка в Excel</small></span>
      <span class="ch"><Icon name="chevron" size={14} /></span>
    </button>{/if}
    <button class="it" onclick={openRules}>
      <span class="ic"><Icon name="sliders" size={17} /></span>
      <span class="m"><b>Правила</b><small>автокатегории для операций</small></span>
      {#if ruleCount != null}<span class="pill">{ruleCount}</span>{/if}<span class="ch"><Icon name="chevron" size={14} /></span>
    </button>
    <button class="it" onclick={openLogos}>
      <span class="ic"><Icon name="tag" size={17} /></span>
      <span class="m"><b>Логотипы</b><small>значки платежей</small></span>
      <span class="ch"><Icon name="chevron" size={14} /></span>
    </button>
    <button class="it" onclick={openNotify}>
      <span class="ic"><Icon name="bell" size={17} /></span>
      <span class="m"><b>Уведомления</b><small>платежи, бюджет, советы</small></span>
      <span class="ch"><Icon name="chevron" size={14} /></span>
    </button>
  </div>
  <div class="grp rise" style="--i:2">
    <button class="it" onclick={openMono}>
      <span class="ic"><Icon name="bank" size={17} /></span>
      <span class="m"><b>Monobank</b><small>{mono || 'синхронизация'}</small></span>
      <span class="pill ok">онлайн</span><span class="ch"><Icon name="chevron" size={14} /></span>
    </button>
    <button class="it" onclick={openApps}>
      <span class="ic"><Icon name="car" size={17} /></span>
      <span class="m"><b>Подключённые приложения</b><small>{apps ? 'Garage видит категорию для заправок' : 'Garage: заправки из операций'}</small></span>
      {#if apps}<span class="pill ok">{apps}</span>{/if}<span class="ch"><Icon name="chevron" size={14} /></span>
    </button>
  </div>
  <p class="ver rise" style="--i:3">Aurum · версия {__APP_VERSION__}</p>
  </div>
  {#if view.desktop}
    <section class="rp rise" style="--i:2">
      <div class="rh"><h2>Правила</h2><button class="btn" onclick={openRules}>Все правила</button><button class="btn gold" onclick={() => { openRules(); openNewRule('EXPENSE'); }}>+ Правило</button></div>
      <p class="rs">Автокатегории: если название операции совпадает, категория ставится сама</p>
      <div class="tb">
        <div class="tr th"><span>Название содержит</span><span>Категория</span><span>Тип</span></div>
        {#if !rlist}
          <p class="em">Загружаю…</p>
        {:else if !rlist.length}
          <p class="em">Правил пока нет</p>
        {:else}
          {#each rlist as r (r.id)}
            <button class="tr" onclick={openRules}>
              <span class="nm"><OpAvatar icon={byCat.get(r.catId)?.icon ?? 'tag'} size={28} name={r.action === 'TRANSFER' ? '' : r.note} /><b>{r.note || '—'}</b></span>
              <span><i class="tag">{target(r)}</i></span>
              <span class="mu">{KIND[r.action] ?? r.action}</span>
            </button>
          {/each}
        {/if}
      </div>
    </section>
  {/if}
  </div>
</Screen>

<style>
  .grp { background: var(--card); border-radius: 18px; box-shadow: var(--shadow); overflow: hidden; margin-bottom: 16px; }
  .it { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; text-align: left; position: relative; transition: background .15s; font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
  .it:active { background: var(--fill); }
  .it + .it::before { content: ""; position: absolute; top: 0; left: 58px; right: 0; height: .5px; background: var(--line); }
  .ic { width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; background: var(--gold-soft); color: var(--gold); flex: none; }
  .m { flex: 1; min-width: 0; }
  .m b { display: block; font-weight: 500; font-size: 15px; }
  .m small { display: block; color: var(--muted); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ch { color: var(--muted); opacity: .6; display: grid; transform: rotate(-90deg); }
  .pill { font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 99px; background: var(--gold-soft); color: var(--gold); font-variant-numeric: tabular-nums; }
  .pill.ok { background: rgba(48,209,88,.16); color: var(--pos); }
  .ver { margin: 18px 0 0; text-align: center; font-size: 12px; color: var(--muted); }
  /* компьютер: список слева, правила справа */
  .dm { display: flex; gap: 22px; align-items: flex-start; }
  .dm .lc { flex: 0 0 340px; min-width: 0; }
  .dm .grp { border-radius: 22px; background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24); }
  .dm .it:hover { background: rgba(232,194,119,.06); }
  .rp { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
  .rh { display: flex; align-items: center; gap: 10px; }
  .rh h2 { flex: 1; margin: 0; font-size: 24px; font-weight: 700; }
  .btn { display: inline-flex; align-items: center; height: 36px; padding: 0 16px; border-radius: 18px; font: inherit; font-size: 14px; font-weight: 500; border: 0; cursor: pointer; white-space: nowrap;
    background: rgba(255,255,255,.07); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.25); color: #F4EEDD; }
  .btn.gold { background: linear-gradient(180deg, #F6E3A1, #D9B24C); color: #1a150d; font-weight: 700; box-shadow: 0 6px 20px -6px rgba(232,194,119,.6), inset 0 1px 0 rgba(255,255,255,.6); }
  .rs { margin: 0 0 6px; font-size: 14px; color: var(--muted); }
  .tb { border-radius: 22px; overflow: hidden; background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24); }
  .tr { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) 110px; align-items: center; gap: 12px; width: 100%; padding: 9px 18px; text-align: left; font: inherit; color: #F4EEDD; background: none; border: 0; border-top: .5px solid rgba(255,255,255,.07); cursor: pointer; }
  .tr:hover { background: rgba(232,194,119,.05); }
  .tr.th { border-top: 0; cursor: default; padding-top: 13px; font-size: 11.5px; font-weight: 600; letter-spacing: .4px; text-transform: uppercase; color: #7D7560; }
  .tr.th:hover { background: none; }
  .tr > span { min-width: 0; }
  .nm { display: flex; align-items: center; gap: 10px; }
  .nm b { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tag { display: inline-block; max-width: 100%; padding: 3px 10px; border-radius: 99px; font-style: normal; font-size: 13px; background: rgba(232,194,119,.14); color: #F0CB82; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; }
  .mu { color: #9A917B; font-size: 13.5px; }
  .em { margin: 0; padding: 20px; text-align: center; color: #9A917B; }
  .dm .m b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (max-width: 1279px) { .dm .lc { flex-basis: 320px; } .tr { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .tr > span:nth-child(3) { display: none; } }
</style>
