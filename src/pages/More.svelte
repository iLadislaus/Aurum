<script>
  import Screen from '../lib/Screen.svelte';
  import Icon from '../lib/Icon.svelte';
  import { sb } from '../lib/supabase.js';
  import { openAnalytics } from '../lib/analytics.svelte.js';
  import { bg } from '../lib/budget.svelte.js';
  import { openMono } from '../lib/monowin.svelte.js';
  import { openRules } from '../lib/rules.svelte.js';
  import { openLogos } from '../lib/logoswin.svelte.js';
  import { openNotify } from '../lib/notifywin.svelte.js';
  import { openApps } from '../lib/appswin.svelte.js';
  import { openFamily } from '../lib/familywin.svelte.js';
  import { loadFamily } from '../lib/family.js';
  import { plural } from '../lib/format.js';
  import { peek } from '../lib/cache.svelte.js';
  import { view } from '../lib/desktop.svelte.js';

  let rules = $state(null), mono = $state(''), apps = $state(0), fam = $state(0);

  const ago = (iso) => {
    const d = Math.round((Date.now() - new Date(iso)) / 3600000);
    return d < 1 ? 'только что' : d < 24 ? `${d} ч назад` : `${Math.round(d / 24)} дн. назад`;
  };

  $effect(() => {
    sb.from('rules').select('id', { count: 'exact', head: true }).then((r) => { if (r.count != null) rules = r.count; });
    sb.from('transactions').select('date').not('mono_op_id', 'is', null).order('date', { ascending: false }).limit(1)
      .then((r) => { if (r.data?.[0]) mono = 'последняя операция ' + ago(r.data[0].date); });
    loadFamily().then((l) => { fam = l.length; }).catch(() => {});
    sb.from('app_links').select('id', { count: 'exact', head: true }).eq('status', 'active').then((r) => { if (r.count != null) apps = r.count; });
  });

  // после правок в окне «Правила» счётчик берётся из свежего списка
  const ruleCount = $derived(peek('rules')?.list.length ?? rules);

</script>

<Screen title="Ещё">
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
    <button class="it" onclick={openFamily}>
      <span class="ic"><Icon name="family" size={17} /></span>
      <span class="m"><b>Семейный доступ</b><small>{fam ? `${fam + 1} ${plural(fam + 1, 'человек', 'человека', 'человек')} ведут общий учёт` : 'пригласить жену или мужа по Gmail'}</small></span>
      {#if fam}<span class="pill ok">{fam + 1}</span>{/if}<span class="ch"><Icon name="chevron" size={14} /></span>
    </button>
  </div>
  <div class="grp rise" style="--i:3">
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
  <p class="ver rise" style="--i:4">Aurum · версия {__APP_VERSION__}</p>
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
</style>
