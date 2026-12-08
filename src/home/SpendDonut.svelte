<script>
  import { _t } from '../lib/i18n.js';
  // Траты месяца по категориям (только на компьютере): кольцо и легенда, как в утверждённом макете
  import { fmt } from '../lib/format.js';
  let { top = [], shown, compact = false } = $props();
  const COL = ['#F6E3A1', '#E8C277', '#C99A3C', '#9C7420', '#5a4a2a'];
  // компактное кольцо на Главной: различимые цвета (крем, золото, медь, розовое золото, бронза), чтобы легенду было легко сопоставить
  const CP = ['#F6E3A1', '#E8B04A', '#C77B3A', '#E39A8A', '#8C7A4A'];
  const total = $derived(top.reduce((s, x) => s + x.v, 0));
  const segs = $derived.by(() => {
    let off = 0;
    // в компактном виде концы скруглены, поэтому зазор шире (скругление съедает ~3.6 из 100)
    const gap = compact ? (top.length > 1 ? 7 : 0) : 1.2, sh = compact && top.length > 1 ? 3.5 : 0;
    return top.map((x, i) => { const len = total ? (x.v / total) * 100 : 0, o = off, l = Math.max(compact ? .5 : 0, len - gap); off += len; return { ...x, c: (compact ? CP : COL)[i % COL.length], da: `${l} ${100 - l}`, off: -(o + sh), pct: Math.round(len) }; });
  });
  let hov = $state(-1);
  const lead = $derived(segs[hov >= 0 ? hov : 0]);
</script>

<div class="cd" class:in={shown} class:cp={compact}>
  {#if !segs.length}
    <p class="em">{_t('В этом месяце трат пока нет')}</p>
  {:else}
    <svg viewBox="0 0 120 120" class="ring" role="img" aria-label={_t('Траты месяца по категориям')}>
      {#if compact}<circle cx="60" cy="60" r="44" class="trk" /><circle cx="60" cy="60" r="35" class="core" />{/if}
      <g transform="rotate(-90 60 60)">
        {#each segs as s, i}
          <circle cx="60" cy="60" r={compact ? 44 : 46} pathLength="100" class="sg" stroke={s.c} stroke-dasharray={s.da} stroke-dashoffset={s.off} class:dim={hov >= 0 && hov !== i}
            role="presentation" onmouseenter={() => (hov = i)} onmouseleave={() => (hov = -1)} />
        {/each}
      </g>
      {#if compact}
        <!-- без крупных цифр в кольце: подпись, а при наведении — категория и её доля -->
        <text x="60" y="57" text-anchor="middle" class="c1">{hov >= 0 ? lead.pct + '%' : _t('ТОП-') + segs.length}</text>
        <text x="60" y="70" text-anchor="middle" class="c2">{hov >= 0 ? (lead.name.length > 12 ? lead.name.slice(0, 11) + '…' : lead.name) : segs.length === 1 ? _t('категория') : segs.length < 5 ? _t('категории') : _t('категорий')}</text>
      {:else}
      <text x="60" y="55" text-anchor="middle" class="t1">{lead.name.length > 14 ? lead.name.slice(0, 13) + '…' : lead.name}</text>
      <text x="60" y="73" text-anchor="middle" class="t2">{lead.pct}%</text>
      {/if}
    </svg>
    <div class="lg">
      {#each segs as s, i}
        <div class="li" class:dim={hov >= 0 && hov !== i} role="presentation" onmouseenter={() => (hov = i)} onmouseleave={() => (hov = -1)}>
          <i style:background={s.c}></i><span>{s.name}</span>{#if compact}<em>{s.pct}%</em>{/if}<b>{fmt(s.v)}</b>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .cd { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 18px; padding: 20px; border-radius: 26px; color: #F4EEDD;
    background: linear-gradient(170deg, #16130B 0%, #0B0B0C 58%, #070708 100%); box-shadow: inset 0 0 0 .5px rgba(232,194,119,.24), 0 18px 40px rgba(184,134,44,.07);
    opacity: 0; transform: translateY(10px); transition: opacity .6s, transform .6s; }
  .cd.in { opacity: 1; transform: none; }
  .ring { width: 170px; height: 170px; flex: none; }
  circle { fill: none; stroke-width: 14; transition: opacity .2s; cursor: default; }
  .dim { opacity: .35; }
  .t1 { fill: #9A917B; font-size: 8.5px; }
  .t2 { fill: #F6E3A1; font-size: 17px; font-weight: 700; }
  .lg { align-self: stretch; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 18px; row-gap: 8px; font-size: 13px; }
  .li { display: flex; align-items: center; gap: 8px; min-width: 0; transition: opacity .2s; }
  .li i { width: 9px; height: 9px; border-radius: 50%; flex: none; }
  .li span { flex: 1; min-width: 0; color: #cfc8b3; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .li b { font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
  .em { margin: 0; color: #9A917B; font-size: 14px; }
  /* компактный вид на Главной (макет «Главная — исправления»): тонкое кольцо сверху, легенда во всю ширину под ним */
  .cp { justify-content: flex-start; gap: 14px; padding: 0; border-radius: 0; background: none; box-shadow: none; }
  .cp .ring { width: 136px; height: 136px; }
  .cp .sg { stroke-width: 10; stroke-linecap: round; }
  .cp .trk { fill: none; stroke: rgba(232,194,119,.08); stroke-width: 10; }
  .cp .core { fill: #15120b; stroke: rgba(232,194,119,.18); stroke-width: .6; }
  .c1 { fill: #9A917B; font-size: 8.5px; letter-spacing: .08em; }
  .c2 { fill: #E8C277; font-size: 9.5px; font-weight: 600; }
  .cp .lg { align-self: stretch; grid-template-columns: minmax(0, 1fr); row-gap: 7px; font-size: 12.5px; }
  .cp .li i { width: 8px; height: 8px; }
  .li em { font-style: normal; width: 34px; text-align: right; color: #7D7560; font-size: 11.5px; font-variant-numeric: tabular-nums; }
  .cp .li b { min-width: 48px; text-align: right; }
</style>
