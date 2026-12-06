// Шапка плана: доход против расходов (обязательные + необязательные) и остаток.
// Дуги пончика считаются от большего из дохода и расходов, чтобы перебор было видно сразу
const GAP = 1.6;
const arc = (len, start, c) => ({ c, da: `${Math.max(0.01, len - GAP)} ${100 - len + GAP}`, off: -(start + GAP / 2) });

export function planRing(inc, mand, opt) {
  const exp = mand + opt, rest = inc - exp, over = rest < 0;
  const base = Math.max(inc, exp, 1);
  const mL = (mand / base) * 100, oL = (opt / base) * 100, rL = over ? 0 : (rest / base) * 100;
  const arcs = [];
  if (mL > 0) arcs.push(arc(mL, 0, '#E8C277'));
  if (oL > 0) arcs.push(arc(oL, mL, '#E07A3C'));
  if (rL > 0) arcs.push(arc(rL, mL + oL, '#7ED08A'));
  const pct = inc > 0 ? Math.round((exp / inc) * 100) : exp > 0 ? 100 : 0;
  const mp = inc > 0 ? Math.round((mand / inc) * 100) : 0;
  const tone = over ? 'bad' : pct > 90 ? 'warn' : 'ok';
  return { inc, mand, opt, exp, rest, over, pct, arcs, tone, mp,
    mandW: (mand / base) * 100, optW: (opt / base) * 100, limitW: (inc / base) * 100 };
}
