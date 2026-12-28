"""Pricing hints from the contractor's own history: which option clients pick, whether this total is above what usually
wins, and line prices above what won before. Plain statistics on decided quotes, shown with their numbers, so the
contractor can see why. Nothing changes a price by itself."""
from statistics import median

from app import db
from app.services import pricing, quotes as Q

MIN_DECIDED = 5
MIN_SAMPLE = 3


def _decided(business_id, exclude_id) -> list[dict]:
    ids = db.rows("""SELECT id FROM quotes WHERE business_id = :b AND id <> :q AND sent_at IS NOT NULL
                     AND status IN ('approved','declined','expired') AND created_at > now() - interval '365 days'
                     ORDER BY created_at DESC LIMIT 400""", b=business_id, q=exclude_id)
    return [Q.load(r["id"], business_id) for r in ids]


def _total(q: dict, option: dict) -> float:
    return pricing.totals(option["lines"], q["tax_rate"], 0)["total"]


def _presented_total(q: dict) -> float | None:
    """What the client was shown: the option they chose, else the recommended / middle one."""
    if not q["options"]:
        return None
    sel = next((o for o in q["options"] if o["id"] == q["selected_option_id"]), None)
    rec = next((o for o in q["options"] if o["recommended"]), None)
    o = sel or rec or q["options"][len(q["options"]) // 2]
    return _total(q, o)


def hints(business_id, q: dict) -> dict:
    past = _decided(business_id, q["id"])
    won = [p for p in past if p["status"] == "approved"]
    out = {"decided": len(past), "won": len(won), "enoughData": len(past) >= MIN_DECIDED, "hints": []}
    # 1. Which tier clients choose when they get options.
    picks = [next((o["tier"] for o in p["options"] if o["id"] == p["selected_option_id"]), None) for p in won if len(p["options"]) > 1]
    picks = [t for t in picks if t]
    if len(picks) >= MIN_SAMPLE:
        top = max(set(picks), key=picks.count)
        out["hints"].append({"kind": "tier", "tone": "info", "tier": top, "share": round(picks.count(top) / len(picks) * 100), "n": len(picks)})
    # 2. Options vs single price.
    multi = [p for p in past if len(p["options"]) > 1]
    single = [p for p in past if len(p["options"]) == 1]
    if len(multi) >= MIN_SAMPLE and len(single) >= MIN_SAMPLE:
        rm = sum(p["status"] == "approved" for p in multi) / len(multi) * 100
        rs = sum(p["status"] == "approved" for p in single) / len(single) * 100
        if abs(rm - rs) >= 15:
            out["hints"].append({"kind": "options", "tone": "info" if rm > rs else "neutral", "multiRate": round(rm), "singleRate": round(rs)})
    if len(past) < MIN_DECIDED:
        return out
    # 3. This quote's total vs totals that won: above every win, or in a range that usually loses.
    cur = max((_total(q, o) for o in q["options"]), default=0)
    totals = [(t, p["status"] == "approved") for p in past if (t := _presented_total(p)) is not None]
    wins = [t for t, w in totals if w]
    if cur and len(wins) >= MIN_SAMPLE and cur > max(wins):
        above = [w for t, w in totals if t > max(wins)]
        out["hints"].append({"kind": "total_high", "tone": "warning", "total": round(cur, 2), "wonMax": round(max(wins), 2),
                             "wonMedian": round(median(wins), 2), "rateAbove": round(sum(above) / len(above) * 100) if above else None,
                             "nAbove": len(above)})
    elif cur and totals:
        above = [w for t, w in totals if t >= cur]
        below = [w for t, w in totals if t < cur]
        if len(above) >= MIN_SAMPLE and below:
            ra, rb = sum(above) / len(above) * 100, sum(below) / len(below) * 100
            if rb - ra >= 20:
                out["hints"].append({"kind": "total_range", "tone": "warning", "total": round(cur, 2), "rateAbove": round(ra), "rateBelow": round(rb)})
    # 4. Line prices above what usually wins for the same price book item.
    won_prices: dict[str, list[float]] = {}
    for p in won:
        for ln in Q.chosen_lines(p):
            if ln["price_item_id"]:
                won_prices.setdefault(str(ln["price_item_id"]), []).append(float(ln["unit_price"]))
    seen = set()
    for o in q["options"]:
        for ln in o["lines"]:
            k = str(ln["price_item_id"] or "")
            if not k or k in seen or len(won_prices.get(k, [])) < MIN_SAMPLE:
                continue
            seen.add(k)
            m = median(won_prices[k])
            if float(ln["unit_price"]) > m * 1.10:
                out["hints"].append({"kind": "line_high", "tone": "warning", "name": ln["name"], "price": float(ln["unit_price"]), "wonMedian": round(m, 2),
                                     "n": len(won_prices[k])})
    return out
