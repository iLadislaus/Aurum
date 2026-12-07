<script>
  // Траты месяца по категориям (только на компьютере): кольцо и легенда, как в утверждённом макете
  import { fmt } from '../lib/format.js';
  let { top = [], shown, compact = false } = $props();
  const COL = ['#F6E3A1', '#E8C277', '#C99A3C', '#9C7420', '#5a4a2a'];
  const total = $derived(top.reduce((s, x) => s + x.v, 0));
  const segs = $derived.by(() => {
    let off = 0;
    return top.map((x, i) => { const len = total ? (x.v / total) * 100 : 0, o = off; off += len; return { ...x, c: COL[i % COL.length], da: `${Math.max(0, len - 1.2)} ${100 - Math.max(0, len - 1.2)}`, off: -o, pct: Math.round(len) }; });
  });
  let hov = $state(-1);
  const lead = $derived(segs[hov >= 0 ? hov : 0]);
</script>

<div class="cd" class:in={shown} class:cp={compact}>
  {#if !segs.length}
    <p class="em">В этом месяце трат пока нет</p>
  {:else}
    <svg viewBox="0 0 120 120" class="ring" role="img" aria-label="Траты месяца по категориям">
      <g transform="rotate(-90 60 60)">
        {#each segs as s, i}
          <circle cx="60" cy="60" r="46" pathLength="100" stroke={s.c} stroke-dasharray={s.da} stroke-dashoffset={s.off} class:dim={hov >= 0 && hov !== i}
            role="presentation" onmouseenter={() => (hov = i)} onmouseleave={() => (hov = -1)} />
        {/each}
      </g>
      <text x="60" y="55" text-anchor="middle" class="t1">{lead.name.length > 14 ? lead.name.slice(0, 13) + '…' : lead.name}</text>
      <text x="60" y="73" text-anchor="middle" class="t2">{lead.pct}%</text>
    </svg>
    <div class="lg">
      {#each segs as s, i}
        <div class="li" class:dim={hov >= 0 && hov !== i} role="presentation" onmouseenter={() => (hov = i)} onmouseleave={() => (hov = -1)}>
          <i style:background={s.c}></i><span>{s.name}</span><b>{fmt(s.v)}</b>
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
  /* компактный вид на Главной: кольцо слева, легенда справа, без своей подложки */
  .cp { flex-direction: row; justify-content: flex-start; gap: 16px; padding: 0; border-radius: 0; background: none; box-shadow: none; }
  .cp .ring { width: 104px; height: 104px; }
  .cp circle { stroke-width: 16; }
  .cp .lg { align-self: center; flex: 1; min-width: 0; grid-template-columns: minmax(0, 1fr); row-gap: 6px; font-size: 12.5px; }
  .cp .li i { width: 8px; height: 8px; }
</style>
