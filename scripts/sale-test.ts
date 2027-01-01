// Offline verification of the Black Friday / Cyber Monday sale: phases,
// preview mode, the vial ladder, Stripe session params (with Stripe mocked —
// nothing is sent to Stripe, no orders), expiry, stack prices and the quiz.
// Run: npx tsx scripts/sale-test.ts
import assert from "node:assert/strict";

async function main() {

type Call = { fn: string; params: any };
const calls: Call[] = [];
/** Earlier orders, for the first-order check. */
const past: { email: string; created: number; account: string; payment_status: string }[] = [];
/** Paid singles orders for the thank-you offers, by session id. */
const orders: Record<string, any> = {};
const PRODUCT = (priceId: string) => `prod_${priceId}`;

class FakeStripe {
  constructor(private key: string) {}
  prices = { retrieve: async (id: string) => ({ id, currency: "usd", unit_amount: LIST[id], product: PRODUCT(id) }) };
  coupons = {
    retrieve: async (id: string) => ({ id, valid: true }),
    list: async () => ({ data: [] }),
    create: async (params: any) => {
      calls.push({ fn: "coupons.create", params });
      return { id: "co_adhoc" };
    },
  };
  promotionCodes = { list: async () => ({ data: [] }) };
  paymentIntents = {
    update: async (id: string, params: any) => {
      const o = Object.values(orders).find((x) => x.payment_intent?.id === id);
      Object.assign(o.payment_intent.metadata, params.metadata);
      return o.payment_intent;
    },
  };
  checkout = {
    sessions: {
      // Earlier orders by email; "pc:" entries live in the POWER CUT account.
      list: async (params: any) => ({
        data: past.filter((x) => x.email === params.customer_details.email && x.created < params.created.lt && x.account === this.key),
      }),
      expire: async (id: string) => {
        calls.push({ fn: "sessions.expire", params: id });
        orders[id].status = "expired";
      },
      create: async (params: any) => {
        calls.push({ fn: "sessions.create", params });
        return { id: "cs_test", url: "https://checkout.test/cs_test" };
      },
      // POWER CUT sessions: "cs_paid…" are paid, anything else isn't.
      // A number in the id = when it was paid (ms); "x2"/"x3" = tier;
      // "kitN" = a POWER CUT built in the singles cart.
      retrieve: async (id: string) => orders[id] ?? ({
        id,
        created: Math.floor(Number(id.match(/\d{13}/)?.[0] ?? Date.now()) / 1000) - 3600,
        payment_intent: { latest_charge: { created: Math.floor(Number(id.match(/\d{13}/)?.[0] ?? Date.now()) / 1000) } },
        amount_subtotal: id.includes("x3") ? 125900 : id.includes("x2") ? 101900 : 59900,
        metadata: id.includes("kit") ? { powercut_kits: id.match(/kit(\d)/)![1] } : {},
        payment_status: id.startsWith("cs_paid") ? "paid" : "unpaid",
        status: id.startsWith("cs_paid") ? "complete" : "open",
        customer_details: { email: "buyer@example.com", phone: "+15555550100", name: "Test Buyer" },
        collected_information: null,
        customer: null,
        amount_total: 44900,
        currency: "usd",
      }),
    },
  };
  static errors = { StripeInvalidRequestError: class extends Error {} };
}
const stripePath = require.resolve("stripe");
require.cache[stripePath] = { id: stripePath, filename: stripePath, loaded: true, exports: { __esModule: true, default: FakeStripe } } as any;
process.env.STRIPE_SECRET_KEY = "sk_test_mock";
process.env.STRIPE_POWERCUT_SECRET_KEY = "rk_test_mock";
process.env.SALE_PREVIEW_SECRET = "letmein";

const { NextRequest } = await import("next/server");
const sale = await import("../app/lib/sale");
const bf = await import("../app/lib/bfStacks");
const { SINGLES_PRICE_IDS, RECOVERY_STACK_PRICE_IDS } = await import("../app/singles/cart/priceCatalog");
const { POST } = await import("../app/api/create-checkout-session/route");
const { TIERS, tierPricing } = await import("../app/getreta/retaBundles");

const R = SINGLES_PRICE_IDS.retatrutide;
const CJC = SINGLES_PRICE_IDS["cjc-ipamorelin"];
const BPC = SINGLES_PRICE_IDS["bpc-tb500"];
const GHK = SINGLES_PRICE_IDS["ghk-cu"];
const KPV = SINGLES_PRICE_IDS.kpv;
const NAD = SINGLES_PRICE_IDS.nad;
const STACK1 = RECOVERY_STACK_PRICE_IDS.one;
const LIST: Record<string, number> = {
  [R]: 21500, [CJC]: 10500, [BPC]: 14500, [GHK]: 8500, [KPV]: 6500, [NAD]: 13500, [STACK1]: 24900,
};
const BULK_PCT: Record<string, number> = { BULK10: 10, BULK15: 15, BULK20: 20 };

const T = (iso: string) => Date.parse(iso);
const realNow = Date.now;
function at<X>(iso: string, fn: () => Promise<X>): Promise<X> {
  Date.now = () => T(iso);
  return fn().finally(() => { Date.now = realNow; });
}

type Item = [string, number];
async function checkout(items: Item[], nowIso: string, opts: { cookie?: string; pc?: string; member?: string } = {}) {
  calls.length = 0;
  const res = await at(nowIso, () =>
    POST(new NextRequest("http://localhost/api/create-checkout-session", {
      method: "POST",
      headers: opts.cookie ? { cookie: opts.cookie } : {},
      body: JSON.stringify({
        items: items.map(([priceId, quantity]) => ({ priceId, quantity })),
        ...(opts.pc ? { powerCutSessionId: opts.pc } : {}),
        ...(opts.member ? { memberEmail: opts.member } : {}),
      }),
    })),
  );
  assert.equal(res.status, 200);
  const params = calls.find((c) => c.fn === "sessions.create")!.params;
  const coupon = calls.find((c) => c.fn === "coupons.create")?.params;
  const lines = params.line_items.map((li: any) => ({ amount: LIST[li.price] * li.quantity, product: PRODUCT(li.price) }));
  let discount = 0;
  const d = params.discounts?.[0];
  if (d?.coupon === "co_adhoc" && coupon.amount_off) {
    discount = coupon.amount_off;
  } else if (d?.coupon === "co_adhoc") {
    for (const l of lines) {
      if (!coupon.applies_to || coupon.applies_to.products.includes(l.product)) {
        discount += Math.round((l.amount * coupon.percent_off) / 100);
      }
    }
  } else if (d?.coupon) {
    const sub = lines.reduce((n: number, l: any) => n + l.amount, 0);
    discount = Math.round((sub * BULK_PCT[d.coupon]) / 100);
  }
  const total = lines.reduce((n: number, l: any) => n + l.amount, 0) - discount;
  return { params, coupon, total };
}

function drawerTotal(items: Item[], nowIso: string, phase?: string) {
  const lines = items.map(([priceId, quantity]) => ({ priceId, quantity, unitPriceCents: LIST[priceId] }));
  const ph = (phase ?? sale.salePhaseAt(T(nowIso))) as any;
  return sale.priceCart(lines, sale.isSaleLive(ph), sale.isEverydaySite(ph)).totalCents;
}

let passed = 0;
async function t(name: string, fn: () => Promise<void> | void) {
  await fn();
  passed++;
  console.log(`ok - ${name}`);
}

const BF = "2026-11-22T12:00:00-05:00";
const CM = "2026-11-29T12:00:00-05:00";
const BEFORE = "2026-11-17T12:00:00-05:00";
const AFTER = "2026-12-01T00:00:01-05:00";
// Stripe total (whole-cent rounding per line) must match the drawer within 1¢ per line.
const sameAsDrawer = async (items: Item[], iso: string, expected: number) => {
  const r = await checkout(items, iso);
  assert.ok(Math.abs(r.total - expected) <= items.length, `stripe total ${r.total} vs ${expected}`);
  assert.equal(drawerTotal(items, iso), expected, "drawer total");
  return r;
};

// ── Window / phases ─────────────────────────────────────────────────────────
await t("phases: pre → Black Friday (Nov 19–27) → Cyber Monday (to Nov 30) → over, ET", () => {
  assert.equal(sale.salePhaseAt(T("2026-11-18T23:59:59-05:00")), "pre");
  assert.equal(sale.salePhaseAt(T("2026-11-19T00:00:00-05:00")), "bf");
  assert.equal(sale.salePhaseAt(T("2026-11-27T23:59:59-05:00")), "bf");
  assert.equal(sale.salePhaseAt(T("2026-11-28T00:00:00-05:00")), "cm");
  assert.equal(sale.salePhaseAt(T("2026-11-30T23:59:59-05:00")), "cm");
  assert.equal(sale.salePhaseAt(T("2026-12-01T00:00:00-05:00")), "new"); // everyday site
  const f = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "long", month: "long", day: "numeric", hour: "numeric", minute: "numeric", hour12: true });
  assert.equal(f.format(new Date(sale.SALE_STARTS_AT_MS)), "Thursday, November 19 at 12:00 AM");
  assert.equal(f.format(new Date(sale.SALE_ENDS_AT_MS)), "Monday, November 30 at 11:59 PM");
});

await t("preview cookie: only with the right secret", () => {
  const now = T(BEFORE);
  assert.equal(sale.resolveSalePhase(now, "bf.letmein", "letmein"), "bf");
  assert.equal(sale.resolveSalePhase(now, "over.letmein", "letmein"), "over");
  assert.equal(sale.resolveSalePhase(now, "bf.wrong", "letmein"), "pre");
  assert.equal(sale.resolveSalePhase(now, "bf.letmein", undefined), "pre");
  assert.equal(sale.resolveSalePhase(now, "nonsense.letmein", "letmein"), "pre");
});

// ── The ladder ──────────────────────────────────────────────────────────────
await t("ladder: 1→20, 2→30, 3→35, 4+→40 for any products", () => {
  const p = (lines: Item[]) => sale.salePctForLines(lines.map(([priceId, quantity]) => ({ priceId, quantity })));
  assert.equal(p([[R, 1]]), 20);
  assert.equal(p([[CJC, 1]]), 20);
  assert.equal(p([[R, 2]]), 30);
  assert.equal(p([[R, 1], [CJC, 1]]), 30);
  assert.equal(p([[R, 3]]), 35);
  assert.equal(p([[BPC, 3]]), 35);
  assert.equal(p([[R, 3], [GHK, 1]]), 40);
  assert.equal(p([[BPC, 2], [CJC, 2]]), 40);
  assert.equal(p([[R, 9]]), 40);
});

await t("checkout during Black Friday: Stripe total = drawer total", async () => {
  let r = await sameAsDrawer([[R, 1]], BF, 17200);
  assert.equal(r.coupon.percent_off, 20);
  assert.equal(r.coupon.applies_to, undefined);
  r = await sameAsDrawer([[CJC, 1]], BF, 8400);
  assert.equal(r.coupon.percent_off, 20);
  await sameAsDrawer([[R, 2]], BF, 30100);
  await sameAsDrawer([[R, 3]], BF, 41925);
  await sameAsDrawer([[R, 1], [CJC, 1]], BF, 22400);
  await sameAsDrawer([[BPC, 1], [CJC, 1]], BF, 17500);              // BUILD 1×
  await sameAsDrawer([[BPC, 2], [CJC, 2]], BF, 30000);              // BUILD 2×
  await sameAsDrawer([[BPC, 3], [CJC, 3]], BF, 45000);              // BUILD 3×
  await sameAsDrawer([[NAD, 2], [BPC, 2]], BF, 33600);              // LIMITLESS 2×
  await sameAsDrawer([[BPC, 1], [KPV, 1], [GHK, 1]], BF, 19175);    // RADIANCE 1×
});

await t("Cyber Monday uses the same ladder; coupon is named for the phase", async () => {
  const r = await sameAsDrawer([[BPC, 2], [KPV, 2], [GHK, 2]], CM, 35400);
  assert.match(r.coupon.name, /Cyber Monday/);
  const b = await checkout([[R, 2]], BF);
  assert.match(b.coupon.name, /Black Friday/);
});

await t("sale coupons never allow stacking a customer code", async () => {
  for (const items of [[[R, 1]], [[R, 2]], [[BPC, 3], [CJC, 3]]] as Item[][]) {
    const r = await checkout(items, BF);
    assert.equal(r.params.allow_promotion_codes, undefined);
    assert.equal(r.coupon.max_redemptions, 1);
  }
});

await t("fixed-price stack lines stay outside the ladder", async () => {
  const r = await sameAsDrawer([[STACK1, 1], [CJC, 2]], BF, 24900 + 14700); // 2 vials → 30%
  assert.deepEqual(r.coupon.applies_to.products, [PRODUCT(CJC)]);
});

await t("POWER CUT add-on: 40% for 24h from payment, then 20%; products, limits and order enforced", async () => {
  const H = 3600e3;
  const now = T(AFTER);
  const paid = (agoMs: number, extra = "") => `cs_paid_${extra}_${now - agoMs}`;
  const post = async (items: Item[], pc: string, more: object = {}) => {
    calls.length = 0;
    const res = await at(AFTER, () => POST(new NextRequest("http://localhost/api/create-checkout-session", {
      method: "POST",
      body: JSON.stringify({ items: items.map(([priceId, quantity]) => ({ priceId, quantity })), powerCutSessionId: pc, ...more }),
    })));
    const s = calls.find((c) => c.fn === "sessions.create")?.params;
    const c = calls.find((x) => x.fn === "coupons.create")?.params;
    return { status: res.status, body: await res.json(), s, c };
  };
  const all = (n: number): Item[] => [[GHK, n], [NAD, n], [KPV, n]];
  let r = await post(all(1), paid(H), { expectedPct: 40 });
  assert.equal(r.status, 200);
  assert.equal(r.c.percent_off, 40);
  assert.ok(r.c.name.length <= 40);
  assert.equal(r.s.customer_email, "buyer@example.com");
  assert.equal(r.s.allow_promotion_codes, undefined);
  assert.equal(r.s.expires_at, Math.floor((now + 23 * H) / 1000)); // closes with the offer
  assert.match(r.s.cancel_url, /\/thankyou\?session_id=cs_paid/);
  assert.equal(r.s.metadata.powercut_addon, "true");
  assert.equal(r.s.metadata.powercut_kits, undefined); // can't unlock another offer
  // Last minute: still 40%, ~30 minutes to pay.
  r = await post(all(1), paid(24 * H - 60e3), { expectedPct: 40 });
  assert.equal(r.c.percent_off, 40);
  assert.equal(r.s.expires_at, Math.floor(now / 1000) + 31 * 60);
  // Ended: a stale page is told, never charged more than it showed; then 20%.
  r = await post(all(1), paid(24 * H), { expectedPct: 40 });
  assert.equal(r.status, 409);
  assert.equal(r.body.offerEnded, true);
  assert.equal(r.s, undefined);
  r = await post(all(1), paid(24 * H), { expectedPct: 20 });
  assert.equal(r.c.percent_off, 20);
  // 2 of each per cycle.
  assert.equal((await post(all(2), paid(H))).status, 200);
  assert.equal((await post(all(3), paid(H))).status, 400);
  assert.equal((await post([[GHK, 2], [GHK, 1]], paid(H))).status, 400);
  assert.equal((await post(all(4), paid(H, "x2"))).status, 200);
  assert.equal((await post(all(5), paid(H, "x2"))).status, 400);
  assert.equal((await post(all(6), paid(H, "x3"))).status, 200);
  assert.equal((await post(all(7), paid(H, "x3"))).status, 400);
  // Nothing that's already in the kit, no unpaid orders.
  for (const id of [R, CJC, BPC, STACK1]) assert.equal((await post([[id, 1]], paid(H))).status, 400);
  assert.equal((await post(all(1), "cs_unpaid_1")).status, 409);
  // Built in the cart (singles account): only orders tagged as a POWER CUT.
  r = await post(all(4), paid(H, "kit2"), { powerCutSource: "singles" });
  assert.equal(r.c.percent_off, 40);
  assert.match(r.s.cancel_url, /\/singles\/thankyou/);
  assert.equal((await post(all(1), paid(H), { powerCutSource: "singles" })).status, 409);
  const { pctOff } = sale;
  assert.deepEqual([1, 2, 4, 6].map((n) => pctOff(28500 * n, 40)), [17100, 34200, 68400, 102600]);
});

await t("sessions can't be paid long after the sale; ≥30 min, ≤24h", async () => {
  for (const iso of [BF, CM, "2026-11-30T23:00:00-05:00", "2026-11-30T23:59:00-05:00"]) {
    const r = await checkout([[R, 2]], iso);
    const now = T(iso) / 1000;
    assert.ok(r.params.expires_at >= now + 30 * 60, `${iso} ≥30 min`);
    assert.ok(r.params.expires_at <= Math.max(sale.SALE_ENDS_AT_MS / 1000, now + 31 * 60), `${iso} capped`);
    assert.ok(r.params.expires_at <= now + 24 * 3600, `${iso} ≤24h`);
    assert.equal(r.coupon.redeem_by, r.params.expires_at);
  }
});

await t("before and after the sale: normal bulk rules, no expiry", async () => {
  for (const iso of [BEFORE]) {
    let r = await sameAsDrawer([[R, 1]], iso, 21500);
    assert.equal(r.params.allow_promotion_codes, true);
    assert.equal(r.params.expires_at, undefined);
    r = await sameAsDrawer([[R, 2]], iso, 38700);
    assert.deepEqual(r.params.discounts, [{ coupon: "BULK10" }]);
    await sameAsDrawer([[R, 1], [CJC, 1]], iso, 32000);
  }
});

await t("preview cookie turns the sale on at checkout before Nov 20", async () => {
  let r = await checkout([[R, 2]], BEFORE, { cookie: "ps_sale_preview=bf.letmein" });
  assert.equal(r.coupon.percent_off, 30);
  r = await checkout([[R, 2]], BEFORE, { cookie: "ps_sale_preview=bf.guess" });
  assert.deepEqual(r.params.discounts, [{ coupon: "BULK10" }]);
});

await t("everyday site (preview mode=new): any-mix 10/15/20 via BULK coupons, member code on 1 vial", async () => {
  const cookie = "ps_sale_preview=new.letmein";
  const go = async (items: Item[], expected: number) => {
    const r = await checkout(items, AFTER, { cookie });
    assert.ok(Math.abs(r.total - expected) <= items.length, `stripe ${r.total} vs ${expected}`);
    assert.equal(drawerTotal(items, AFTER, "new"), expected, "drawer");
    assert.equal(r.params.expires_at, undefined);
    return r;
  };
  let r = await go([[R, 1]], 21500);
  assert.equal(r.params.allow_promotion_codes, true);
  r = await go([[R, 1], [CJC, 1]], 28800); // 2 different vials → 10%
  assert.deepEqual(r.params.discounts, [{ coupon: "BULK10" }]);
  r = await go([[R, 1], [CJC, 1], [GHK, 1]], Math.round((21500 + 10500 + LIST[GHK]) * 0.85));
  assert.deepEqual(r.params.discounts, [{ coupon: "BULK15" }]);
  r = await go([[R, 2], [CJC, 2]], 51200); // 4+ → 20%
  assert.deepEqual(r.params.discounts, [{ coupon: "BULK20" }]);
  // Launched: no cookie needed after the sale.
  r = await checkout([[R, 1], [CJC, 1]], AFTER);
  assert.deepEqual(r.params.discounts, [{ coupon: "BULK10" }]);
  assert.equal(sale.salePhaseAt(T(AFTER)), sale.SITE_V2_LIVE ? "new" : "over");
});

await t("build-your-own POWER CUT: exact $599 / $1,019 / $1,259, extras 20% off, no codes", async () => {
  const go = async (items: Item[], expected: number, kits: number) => {
    const r = await checkout(items, AFTER);
    assert.equal(r.total, expected, "stripe total");
    assert.equal(drawerTotal(items, AFTER), expected, "drawer total");
    const priced = sale.priceCart(items.map(([priceId, quantity]) => ({ priceId, quantity, unitPriceCents: LIST[priceId] })), false, true);
    assert.equal(priced.lineCents.reduce((a, b) => a + b, 0), expected, "rows add up");
    assert.equal(r.params.metadata?.powercut_kits, kits ? String(kits) : undefined);
    if (kits) {
      assert.equal(r.params.allow_promotion_codes, undefined);
      assert.ok(r.coupon.name.length <= 40);
      assert.equal(r.coupon.max_redemptions, 1);
    }
    return r;
  };
  await go([[R, 2], [CJC, 2], [BPC, 2]], 59900, 1);
  await go([[BPC, 4], [R, 4], [CJC, 4]], 101900, 2);
  await go([[R, 6], [CJC, 6], [BPC, 6]], 125900, 3);
  await go([[R, 8], [CJC, 8], [BPC, 8]], 185800, 4);
  await go([[R, 2], [CJC, 2], [BPC, 2], [GHK, 1]], 66700, 1);
  await go([[R, 2], [CJC, 2], [BPC, 2], [NAD, 1]], 70700, 1);
  await go([[R, 3], [CJC, 2], [BPC, 2]], 77100, 1);
  await go([[R, 5], [CJC, 5], [BPC, 5]], 139100, 2);
  await go([[R, 2], [CJC, 2], [BPC, 1]], 62800, 0); // not a kit: normal 20%
  // Fixed-price FULL REPAIR stack in the same cart stays at its price.
  const s = await go([[STACK1, 1], [R, 2], [CJC, 2], [BPC, 2]], 24900 + 59900, 1);
  assert.deepEqual(s.coupon.applies_to.products, [PRODUCT(R), PRODUCT(CJC), PRODUCT(BPC)]);
  // The Black Friday ladder is untouched.
  const b = await checkout([[R, 2], [CJC, 2], [BPC, 2]], BF);
  assert.equal(b.coupon.percent_off, 40);
  // Stack pages agree with the cart: BUILD 2× + Retatrutide = a POWER CUT.
  assert.equal(bf.priceLines(bf.linesFor(["bpc-tb500", "cjc-ipamorelin"], 2, ["retatrutide"]), "new").price, 59900);
});

await t("build-your-own POWER CUT nudges", async () => {
  const kit = await import("../app/lib/powerCutKit");
  const n = (items: Item[]) =>
    kit.nextKitStep(
      items.map(([priceId, quantity]) => ({ priceId, quantity })),
      (id) => LIST[id],
      (ls) => sale.priceCart(ls, false, true).totalCents,
    );
  let r = n([[R, 2], [CJC, 2], [BPC, 1]])!;
  assert.deepEqual(r, { kits: 1, add: [{ priceId: BPC, quantity: 1 }], addVials: 1, deltaCents: -2900 });
  r = n([[R, 5], [CJC, 5], [BPC, 5]])!;
  assert.equal(r.kits, 3);
  assert.equal(r.deltaCents, -13200);
  assert.equal(n([[R, 4], [CJC, 4], [BPC, 3]])!.deltaCents, 101900 - 122700);
  assert.equal(n([[R, 2], [CJC, 2]])!.deltaCents, 8700);
  assert.equal(n([[R, 2], [CJC, 2], [BPC, 2]]), null); // done: no nagging
  assert.equal(n([[R, 1]]), null);
  assert.equal(n([[GHK, 4]]), null);
  assert.equal(n([[R, 20], [CJC, 20], [BPC, 20]]), null); // at the cap
  // Every nudge is honest and reachable.
  for (let a = 0; a <= 20; a += 1) for (let c = 0; c <= 20; c += 1) for (let p = 0; p <= 20; p += 1) {
    const x = n([[R, a], [CJC, c], [BPC, p]]);
    if (!x) continue;
    const q: Record<string, number> = { [R]: a, [CJC]: c, [BPC]: p };
    const before = drawerTotal([[R, a], [CJC, c], [BPC, p]], AFTER);
    for (const y of x.add) q[y.priceId] += y.quantity;
    assert.ok(Math.max(...Object.values(q)) <= 20);
    assert.equal(drawerTotal(Object.entries(q), AFTER) - before, x.deltaCents);
  }
});

await t("singles thank-you offers: upgrade for the difference, 30% extras on a first order, once each, 24h", async () => {
  const so = await import("../app/lib/singlesOffer");
  const { POST: OFFER } = await import("../app/api/singles-offer/route");
  const H = 3600e3;
  const now = T(AFTER);
  let n = 0;
  /** A paid order, at the prices the cart really charges. */
  const order = (items: Item[], o: { ago?: number; pct?: number; meta?: object; refunded?: number; paid?: boolean } = {}) => {
    const lines = items.map(([priceId, quantity]) => ({ priceId, quantity, unitPriceCents: LIST[priceId] }));
    const p = sale.priceCart(lines, false, true);
    const id = `cs_order_${++n}`;
    orders[id] = {
      created: (now - (o.ago ?? H)) / 1000 - 300,
      id, status: "complete", payment_status: o.paid === false ? "unpaid" : "paid", metadata: o.meta ?? {},
      customer_details: { email: "buyer@example.com" },
      line_items: { data: lines.map((l, i) => ({ price: { id: l.priceId }, quantity: l.quantity, amount_total: Math.round(p.lineCents[i] * (1 - (o.pct ?? 0) / 100)) })) },
      payment_intent: { id: `pi_${n}`, metadata: {}, latest_charge: { created: (now - (o.ago ?? H)) / 1000, amount_refunded: o.refunded ?? 0 } },
    };
    return id;
  };
  const go = async (sessionId: string, kind: string, slugs?: string[], expectedPct?: number) => {
    calls.length = 0;
    const res = await at(AFTER, () => OFFER(new NextRequest("http://localhost/api/singles-offer", { method: "POST", body: JSON.stringify({ sessionId, kind, slugs, expectedPct }) })));
    const s = calls.find((c) => c.fn === "sessions.create")?.params;
    const c = calls.find((x) => x.fn === "coupons.create")?.params;
    const list = s?.line_items.reduce((a: number, l: any) => a + LIST[l.price] * l.quantity, 0);
    const total = s && (c.amount_off ? list - c.amount_off : list - Math.round((list * c.percent_off) / 100));
    return { status: res.status, s, c, list, total };
  };
  // [bought, upgrade price, list value of what they get]
  for (const [items, price, list] of [
    [[[R, 1]], 38400, 71500],
    [[[R, 2]], 21200, 50000],
    [[[BPC, 1], [CJC, 1]], 37400, 68000],
    [[[BPC, 2], [CJC, 2]], 19900, 43000],
  ] as [Item[], number, number][]) {
    const r = await go(order(items), "upgrade");
    assert.equal(r.status, 200);
    assert.equal(r.total, price);
    assert.equal(r.list, list);
    assert.equal(r.s.metadata.powercut_kits, "1");
    assert.equal(r.s.customer_email, "buyer@example.com");
    assert.equal(r.s.expires_at, (now + 23 * H) / 1000);
    assert.match(r.s.cancel_url, /thankyou\?session_id=cs_order/);
  }
  // Credit is what they really paid (10% member code), and only 2 vials count.
  assert.equal((await go(order([[R, 1]], { pct: 10 }), "upgrade")).total, 59900 - 19350);
  assert.equal((await go(order([[R, 3]]), "upgrade")).total, 59900 - 36550);
  let overpaid = 0;
  // Every order: first order + upgrade = $599 for the kit, and always a real deal.
  for (let a = 0; a <= 4; a++) for (let c = 0; c <= 4; c++) for (let b = 0; b <= 4; b++) for (const g of [0, 1]) {
    const items = ([[R, a], [CJC, c], [BPC, b], [GHK, g]] as Item[]).filter((x) => x[1] > 0);
    if (!items.length) continue;
    // Extras: everything they didn't buy except Reta, no repeats.
    const ex = so.extrasOffer(items.map(([priceId, quantity]) => ({ priceId, quantity, paidCents: 1 })));
    const rest = (Object.keys(SINGLES_PRICE_IDS) as (keyof typeof SINGLES_PRICE_IDS)[])
      .filter((s) => s !== "retatrutide" && !items.some(([pid]) => pid === SINGLES_PRICE_IDS[s]));
    assert.deepEqual([...ex].sort(), rest.sort());
    const p = sale.priceCart(items.map(([priceId, quantity]) => ({ priceId, quantity, unitPriceCents: LIST[priceId] })), false, true);
    const lines = items.map(([priceId, quantity], i) => ({ priceId, quantity, paidCents: p.lineCents[i] }));
    const u = so.upgradeOffer(lines);
    if (p.kit || a + b + c === 0) { if (a + b + c === 0) assert.equal(u, null); continue; }
    // One vial short of a kit can already cost more than $599: nothing to charge.
    const credit = ([[R, a], [CJC, c], [BPC, b]] as Item[]).reduce((x, [pid, q]) => {
      const l = lines.find((y) => y.priceId === pid);
      return l ? x + (l.paidCents * Math.min(q, 2)) / q : x;
    }, 0);
    if (Math.round(credit) >= 59900) { assert.equal(u, null); overpaid++; continue; }
    assert.equal(u!.priceCents + u!.creditCents, 59900);
    const list = u!.add.reduce((x, y) => x + LIST[SINGLES_PRICE_IDS[y.slug]] * y.quantity, 0);
    assert.ok(u!.priceCents <= list * 0.65, `${a}/${c}/${b}: ${u!.priceCents} of ${list}`);
  }
  assert.ok(overpaid > 0);
  // First order: 30% off anything they didn't buy, 1 vial each.
  let r = await go(order([[R, 1]]), "extras", ["cjc-ipamorelin"], 30);
  assert.equal(r.total, 7350);
  assert.equal(r.s.metadata.powercut_kits, undefined);
  r = await go(order([[R, 1]]), "extras", ["cjc-ipamorelin", "bpc-tb500", "nad", "ghk-cu", "kpv"], 30);
  assert.equal(r.total, 37450);
  assert.ok(r.s.line_items.every((l: any) => l.quantity === 1));
  for (const bad of [["retatrutide"], ["kpv", "retatrutide"], ["nope"], [], undefined]) {
    assert.equal((await go(order([[GHK, 1]]), "extras", bad as any)).status, 400);
  }
  assert.equal((await go(order([[GHK, 1]]), "extras", ["ghk-cu"])).status, 400); // already bought
  // Returning customer (either account): 20%, and never more than the page showed.
  for (const account of ["sk_test_mock", "rk_test_mock"]) {
    past.length = 0;
    past.push({ email: "buyer@example.com", created: now / 1000 - 40 * 86400, account, payment_status: "paid" });
    r = await go(order([[R, 1]]), "extras", ["cjc-ipamorelin"], 20);
    assert.equal(r.total, 8400);
    assert.equal((await go(order([[R, 1]]), "extras", ["cjc-ipamorelin"], 30)).status, 409);
    assert.equal((await go(order([[R, 1]]), "upgrade")).total, 38400); // upgrade is for everyone
  }
  // Unpaid, or placed after this order: still a first order.
  past.length = 0;
  past.push({ email: "buyer@example.com", created: now / 1000 - 40 * 86400, account: "sk_test_mock", payment_status: "unpaid" });
  past.push({ email: "buyer@example.com", created: now / 1000 - 60, account: "sk_test_mock", payment_status: "paid" });
  assert.equal((await go(order([[R, 1]]), "extras", ["cjc-ipamorelin"], 30)).total, 7350);
  past.length = 0;
  assert.equal((await go(order([[GHK, 1]]), "upgrade")).status, 409); // nothing to put toward a kit
  // Once per order: reopening closes the earlier checkout; paid = used up.
  const id = order([[R, 2]]);
  orders.cs_test = { id: "cs_test", status: "open" };
  await go(id, "upgrade");
  r = await go(id, "upgrade");
  assert.equal(r.status, 200);
  assert.equal(calls.filter((c) => c.fn === "sessions.expire").length, 1);
  orders.cs_test.status = "complete";
  assert.equal((await go(id, "upgrade")).status, 409);
  assert.equal((await go(id, "extras", ["kpv"])).status, 200); // the other offer still stands
  // No offer: too late, unpaid, refunded, or an order with/from another offer.
  for (const o of [{ ago: 24 * H }, { paid: false }, { refunded: 100 }, { meta: { singles_offer: "extras" } }, { meta: { powercut_addon: "true" } }, { meta: { powercut_kits: "1" } }]) {
    assert.equal((await go(order([[R, 1]], o), "upgrade")).status, 409);
  }
  assert.equal((await go("nope", "upgrade")).status, 409);
  assert.equal((await go(id, "free")).status, 400);
});

await t("quiz bundle: POWER CUT + extra in one checkout at 30% off, referral kept, not re-offered", async () => {
  const pb = await import("../app/lib/powerCutBundle");
  const { POST: BUNDLE } = await import("../app/api/powercut-bundle/route");
  const go = async (body: object, iso = AFTER) => {
    calls.length = 0;
    const res = await at(iso, () => BUNDLE(new NextRequest("http://localhost/api/powercut-bundle", { method: "POST", body: JSON.stringify(body) })));
    const s = calls.find((c) => c.fn === "sessions.create")?.params;
    const c = calls.find((x) => x.fn === "coupons.create")?.params;
    const total = s && s.line_items.reduce((a: number, l: any) => a + LIST[l.price] * l.quantity, 0) - c.amount_off;
    return { status: res.status, s, c, total };
  };
  const want: Record<string, [string, number[]]> = {
    gut: [KPV, [69000, 120100, 153200]],
    skin: [GHK, [71800, 125700, 161600]],
    energy: [NAD, [78800, 139700, 182600]],
  };
  for (const [addon, [priceId, totals]] of Object.entries(want)) {
    for (const tier of [1, 2, 3] as const) {
      const r = await go({ tier, addon });
      assert.equal(r.status, 200);
      assert.equal(r.total, totals[tier - 1], `${addon} ${tier}`);
      const shown = pb.bundlePrice(tier, pb.bundleExtra(addon as any)!.slug);
      assert.equal(shown.price, r.total, "page = charge");
      assert.equal(shown.kitCents + shown.extraCents, r.total);
      assert.deepEqual(r.s.line_items, [R, CJC, BPC, priceId].map((price) => ({ price, quantity: tier * 2 })));
      assert.equal(r.s.metadata.powercut_kits, String(tier));
      assert.equal(r.s.metadata.powercut_quiz_extra, pb.bundleExtra(addon as any)!.slug);
      assert.ok(r.c.name.length <= 40);
      assert.equal(r.s.client_reference_id, undefined);
      assert.equal(r.s.customer_creation, undefined);
      assert.match(r.s.cancel_url, new RegExp(`getpowercut\\?quiz=1&tier=${tier}&addon=${addon}$`));
    }
  }
  const ref = await go({ tier: 1, addon: "gut", referral: "0f3b7c1e-aaaa-4bbb-8ccc-123456789abc" });
  assert.equal(ref.s.client_reference_id, "0f3b7c1e-aaaa-4bbb-8ccc-123456789abc");
  assert.equal(ref.s.customer_creation, "always");
  assert.equal((await go({ tier: 1, addon: "gut", referral: "" })).s.client_reference_id, undefined);
  for (const bad of [{ tier: 4, addon: "gut" }, { tier: 1, addon: "lean" }, { tier: 1 }, { tier: "1", addon: "gut" }]) {
    assert.equal((await go(bad)).status, 400);
  }
  assert.equal((await go({ tier: 1, addon: "gut" }, BF)).status, 409); // sale: old flow
  // Thank-you page: 40% on the other two products only.
  orders.cs_quiz = {
    id: "cs_quiz", payment_status: "paid", created: T(AFTER) / 1000 - 60, metadata: { powercut_kits: "1", powercut_quiz_extra: "kpv" },
    payment_intent: { latest_charge: { created: T(AFTER) / 1000 - 60 } }, customer_details: { email: "buyer@example.com" },
  };
  const addOn = (priceId: string) => at(AFTER, () => POST(new NextRequest("http://localhost/api/create-checkout-session", {
    method: "POST", body: JSON.stringify({ items: [{ priceId, quantity: 1 }], powerCutSessionId: "cs_quiz", powerCutSource: "singles" }),
  })));
  assert.equal((await addOn(KPV)).status, 400);
  assert.equal((await addOn(NAD)).status, 200);
});

await t("member prices: next level up, cart = Stripe for every mix, POWER CUT stays $599", async () => {
  const M = { member: "buyer@example.com" };
  const shown = (items: Item[], member: boolean) =>
    sale.priceCart(items.map(([priceId, quantity]) => ({ priceId, quantity, unitPriceCents: LIST[priceId] })), false, true, member);
  const go = async (items: Item[], expected: number) => {
    const r = await checkout(items, AFTER, M);
    assert.equal(r.total, expected);
    assert.equal(shown(items, true).totalCents, expected);
    assert.equal(r.params.metadata.member_price, "true");
    assert.equal(r.params.allow_promotion_codes, undefined);
    assert.ok(r.coupon.name.length <= 40);
    return r;
  };
  await go([[R, 1]], 19350);
  await go([[R, 2]], 36550);
  await go([[R, 3]], 51600);
  await go([[BPC, 2], [CJC, 2]], 37500);
  await go([[R, 2], [CJC, 2], [BPC, 2]], 59900);
  await go([[R, 2], [CJC, 2], [BPC, 2], [GHK, 1]], 59900 + 6375);
  const s = await go([[STACK1, 1], [R, 1]], 24900 + 19350);
  assert.deepEqual(s.coupon.applies_to.products, [PRODUCT(R)]);
  // Every small cart: page = charge, and a member never pays more.
  for (let a = 0; a <= 3; a++) for (let c = 0; c <= 3; c++) for (let b = 0; b <= 3; b++) for (const g of [0, 1]) {
    const items = ([[R, a], [CJC, c], [BPC, b], [GHK, g]] as Item[]).filter((x) => x[1] > 0);
    if (!items.length) continue;
    const m = shown(items, true);
    assert.ok(Math.abs((await checkout(items, AFTER, M)).total - m.totalCents) <= 1, `${a}/${c}/${b}/${g}`);
    assert.ok(Math.abs(m.lineCents.reduce((x, y) => x + y, 0) - m.totalCents) <= 2);
    assert.ok(m.totalCents <= shown(items, false).totalCents);
  }
  // Non-members and junk emails: unchanged, and one vial keeps the code box.
  for (const member of [undefined, "nope", "a b@c.d"]) {
    const r = await checkout([[R, 1]], AFTER, { member });
    assert.equal(r.total, 21500);
    assert.equal(r.params.allow_promotion_codes, true);
  }
  // A sale isn't touched by membership.
  assert.equal((await checkout([[R, 2]], BF, M)).coupon.percent_off, 30);
  assert.deepEqual(sale.everydayNextStep(1, true), { pct: 15, addVials: 1 });
  assert.deepEqual(sale.everydayNextStep(1), { pct: 10, addVials: 1 });
  assert.equal(sale.everydayNextStep(4, true), null);
  assert.equal(bf.priceLines(bf.linesFor(["bpc-tb500", "cjc-ipamorelin"], 2), "new", true).price, 37500);
});

// ── Display prices ──────────────────────────────────────────────────────────
await t("stack page prices", () => {
  const price = (slug: keyof typeof bf.STACKS, sets: number) =>
    bf.priceLines(bf.linesFor(bf.STACKS[slug].items, sets)).price;
  assert.deepEqual([1, 2, 3].map((n) => price("shred", n)), [17200, 30100, 41925]);
  assert.deepEqual([1, 2, 3].map((n) => price("build", n)), [17500, 30000, 45000]);
  assert.deepEqual([1, 2, 3].map((n) => price("radiance", n)), [19175, 35400, 53100]);
  assert.deepEqual([1, 2, 3].map((n) => price("limitless", n)), [19600, 33600, 50400]);
  assert.deepEqual([1, 2, 3].map((n) => price("foreverstrong", n)), [20475, 37800, 56700]);
  assert.deepEqual([1, 2, 3].map((n) => price("limitlessplus", n)), [22425, 41400, 62100]);
  for (const s of Object.values(bf.STACKS)) assert.deepEqual(s.sizes.map((x) => x.sets), [1, 2, 3]);
});

await t("getreta tiers during the sale: $172 / $301 / $419.25", () => {
  const p = (v: number) => tierPricing(TIERS.find((x) => x.vials === v)!, true);
  assert.deepEqual([p(1).discounted, p(2).discounted, p(3).discounted], [17200, 30100, 41925]);
  assert.equal(tierPricing(TIERS[1], false).discounted, 38700);
});

await t("POWER CUT: TRANSFORM codes, $449 / $799 / $1,099, savings vs singles", () => {
  const s = sale.POWERCUT_SALE;
  assert.deepEqual([s.single.code, s.double.code, s.triple.code], ["TRANSFORM", "TRANSFORM2", "TRANSFORM3"]);
  assert.deepEqual([s.single.saleCents, s.double.saleCents, s.triple.saleCents], [44900, 79900, 109900]);
  const pct = (id: string) => Math.round(((sale.POWERCUT_VALUE_CENTS[id] - s[id].saleCents) / sale.POWERCUT_VALUE_CENTS[id]) * 100);
  assert.deepEqual([pct("single"), pct("double"), pct("triple")], [52, 57, 61]);
  assert.equal(sale.withPromoCode("https://buy.stripe.com/x", "TRANSFORM"), "https://buy.stripe.com/x?prefilled_promo_code=TRANSFORM");
});

// ── Quiz ────────────────────────────────────────────────────────────────────
await t("quiz routing", () => {
  const q = bf.resolveQuiz;
  assert.deepEqual(q("fat", 2, null), { kind: "stack", slug: "shred", sets: 2, addon: null });
  assert.deepEqual(q("fat", 3, "muscle"), { kind: "powercut", tier: 3, addon: null });
  assert.deepEqual(q("fat", 1, "skin"), { kind: "stack", slug: "shred", sets: 1, addon: "skin" });
  assert.deepEqual(q("muscle", 2, "lean"), { kind: "powercut", tier: 2, addon: null });
  assert.deepEqual(q("muscle", 3, "gut"), { kind: "stack", slug: "foreverstrong", sets: 3, addon: null });
  assert.deepEqual(q("muscle", 1, "energy"), { kind: "stack", slug: "build", sets: 1, addon: "energy" });
  assert.deepEqual(q("both", 2, "skin"), { kind: "powercut", tier: 2, addon: "skin" });
  assert.deepEqual(q("glow", null, "lean"), { kind: "stack", slug: "radiance", sets: null, addon: "lean" });
  assert.deepEqual(q("energy", null, "gut"), { kind: "stack", slug: "limitlessplus", sets: null, addon: null });
  assert.deepEqual(q("energy", null, null), { kind: "stack", slug: "limitless", sets: null, addon: null });
  assert.ok(!bf.EXTRA_OPTIONS.glow.includes("skin") && !bf.EXTRA_OPTIONS.glow.includes("gut"));
  assert.ok(!bf.EXTRA_OPTIONS.both.includes("lean") && !bf.EXTRA_OPTIONS.both.includes("muscle"));
  // Gut add-on on a stack that already has BPC/TB only adds KPV.
  assert.deepEqual(bf.addonProducts("gut", bf.STACKS.shred.items), ["kpv", "bpc-tb500"]);
  assert.deepEqual(bf.addonProducts("gut", bf.STACKS.build.items), ["kpv"]);
  assert.equal(bf.quizResultHref(q("fat", 2, "skin")), "/shred?quiz=1&sets=2&addon=skin");
  assert.equal(bf.quizResultHref(q("both", 3, "gut")), "/powercutsale?quiz=1&tier=3&addon=gut");
});

await t("next-step nudges", () => {
  const n = (lines: Item[]) => sale.nextSaleStep(lines.map(([priceId, quantity]) => ({ priceId, quantity })));
  assert.deepEqual(n([]), { pct: 20, addVials: 1 });
  assert.deepEqual(n([[R, 2]]), { pct: 35, addVials: 1 });
  assert.deepEqual(n([[CJC, 3]]), { pct: 40, addVials: 1 });
  assert.equal(n([[R, 4]]), null);
});

await t("every stack image exists in /public", async () => {
  const { existsSync } = await import("node:fs");
  const paths = new Set<string>();
  for (const st of Object.values(bf.STACKS)) {
    paths.add(st.hero);
    for (const sz of st.sizes) paths.add(sz.image);
    for (const h of Object.values(st.heroBySets ?? {})) if (h) paths.add(h);
  }
  for (const p of paths) {
    assert.ok(existsSync(`public${decodeURIComponent(p)}`), `missing ${p}`);
  }
});

await t("weeks of supply read correctly", () => {
  assert.equal(bf.supplyFor("kpv", 1), "5 weeks");
  assert.equal(bf.supplyFor("kpv", 2), "10 weeks");
  assert.equal(bf.supplyFor("retatrutide", 2), "12–16 weeks");
});

await t("SHRED 1 vial + add-on reaches 30%; + gut add-on 35%", () => {
  const g = bf.priceLines(bf.linesFor(bf.STACKS.shred.items, 1, ["kpv", "bpc-tb500"]));
  assert.equal(g.pct, 35);
  const p = bf.priceLines(bf.linesFor(bf.STACKS.shred.items, 1, ["ghk-cu"]));
  assert.equal(p.pct, 30);
  assert.equal(p.price, Math.round((21500 + 8500) * 0.7));
});

await t("urgency escalates on Cyber Monday only; countdown formats", async () => {
  const { saleUrgency, formatRemaining } = await import("../app/components/SaleUrgency");
  const H = 3_600_000;
  assert.equal(saleUrgency("bf", H).label, "BLACK FRIDAY SALE");
  assert.equal(saleUrgency("cm", 3 * 24 * H).label, "CYBER MONDAY SALE");
  assert.equal(saleUrgency("cm", 24 * H).label, "LAST DAY");
  assert.equal(saleUrgency("cm", 3 * H).label, "FINAL 3 HOURS");
  assert.equal(saleUrgency("cm", H).label, "FINAL HOUR");
  assert.equal(formatRemaining(2 * 86400e3 + 4 * H + 31 * 60e3 + 12e3), "2d 04h 31m 12s");
});

console.log(`\n${passed} checks passed`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
