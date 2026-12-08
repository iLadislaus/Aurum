// AURUM — быстрый ввод трат без входа в аккаунт (виджет «Команды» на iPhone и страница quick.html).
// Доступ по ключу из quick_keys (в базе только его sha256). Ключ умеет одно: добавить расход на разрешённый счёт.
// Развёртывать без проверки JWT (verify_jwt = false): у «Команд» и у страницы нет входа Supabase.
//   {k, action: "refs"}                     → счета, категории и сумма трат за сегодня
//   {k, amount, cat, acc?, note?, reply?}   → записать расход; reply: "text" — ответ простым текстом (для «Команд»)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-client-info, apikey, content-type",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "content-type": "application/json; charset=utf-8" } });
const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { ...CORS, "content-type": "text/plain; charset=utf-8" } });

const sha256 = async (s: string) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const money = (v: number) => new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(v).replace(/[  ]/g, " ") + " ₴";
// начало сегодняшнего дня по Киеву, в UTC
function kyivDayStart(now = new Date()) {
  const day = now.toLocaleDateString("en-CA", { timeZone: "Europe/Kyiv" });
  const off = new Date(now.toLocaleString("en-US", { timeZone: "Europe/Kyiv" })).getTime() - new Date(now.toLocaleString("en-US", { timeZone: "UTC" })).getTime();
  return new Date(new Date(day + "T00:00:00Z").getTime() - off).toISOString();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json({ ok: false, message: "Метод не поддерживается" }, 405);
  const body = await req.json().catch(() => null);
  const asText = body?.reply === "text";
  const fail = (message: string, status: number) => (asText ? text(message, status) : json({ ok: false, message }, status));
  try {
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const k = String(body?.k ?? "");
    if (!/^[0-9a-f]{32,64}$/.test(k)) return fail("Нет ключа доступа", 401);
    const key = await db.from("quick_keys").select("id,accounts,revoked").eq("token_hash", await sha256(k)).maybeSingle();
    if (key.error) throw key.error;
    if (!key.data || key.data.revoked) return fail("Ключ не подходит или отозван", 401);
    const allowed: number[] = (key.data.accounts ?? []).map(Number);

    if (body?.action === "refs") {
      const since = new Date(Date.now() - 90 * 864e5).toISOString();
      const [accs, cats, used, today] = await Promise.all([
        db.from("accounts").select("id,name").in("id", allowed),
        db.from("categories").select("id,name").eq("type", "EXPENSE"),
        db.from("transactions").select("category_id").eq("action", "EXPENSE").gte("date", since).limit(5000),
        db.from("transactions").select("amount").eq("action", "EXPENSE").in("account_id", allowed).gte("date", kyivDayStart()),
      ]);
      for (const r of [accs, cats, used, today]) if (r.error) throw r.error;
      // категории — по тому, как часто ими пользуются
      const n = new Map<number, number>();
      for (const t of used.data!) if (t.category_id != null) n.set(t.category_id, (n.get(t.category_id) ?? 0) + 1);
      const catList = cats.data!.sort((a, b) => (n.get(b.id) ?? 0) - (n.get(a.id) ?? 0) || a.name.localeCompare(b.name));
      const accList = allowed.map((id) => accs.data!.find((a) => a.id === id)).filter(Boolean);
      const sum = today.data!.reduce((s, t) => s + Number(t.amount), 0);
      return json({ ok: true, accounts: accList, cats: catList, today: sum });
    }

    const amount = Math.round(Number(String(body?.amount ?? "").replace(",", ".").replace(/\s/g, "")) * 100) / 100;
    if (!(amount > 0 && amount <= 1_000_000)) return fail("Введите сумму больше нуля", 400);
    const acc = body?.acc == null || body?.acc === "" ? allowed[0] : Number(body.acc);
    if (!allowed.includes(acc)) return fail("Этот счёт недоступен", 403);
    const cat = await db.from("categories").select("id,name").eq("id", Number(body?.cat)).eq("type", "EXPENSE").maybeSingle();
    if (cat.error) throw cat.error;
    if (!cat.data) return fail("Нет такой категории", 400);
    const note = String(body?.note ?? "").trim().slice(0, 200) || null;

    const ins = await db.from("transactions").insert({
      date: new Date().toISOString(), action: "EXPENSE", amount, category_id: cat.data.id, account_id: acc, currency: "UAH", note,
    }).select("id").single();
    if (ins.error) throw ins.error;
    await db.from("quick_keys").update({ last_used_at: new Date().toISOString() }).eq("id", key.data.id);
    const msg = `Записано: ${money(amount)} · ${cat.data.name}`;
    return asText ? text(msg) : json({ ok: true, id: ins.data.id, message: msg });
  } catch (e) {
    console.error("[QUICK]", e instanceof Error ? e.message : e);
    return fail("Не получилось, попробуйте ещё раз", 500);
  }
});
