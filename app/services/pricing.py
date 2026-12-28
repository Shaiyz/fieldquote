"""Quote math: line totals, tax on taxable lines, margin, deposit. Money is Decimal, rounded half-up to cents."""
from decimal import Decimal

from app.util import money


def sell_price(unit_cost, unit_price, margin_pct) -> Decimal:
    """A fixed price wins; otherwise cost plus the company's markup."""
    if unit_price is not None:
        return money(unit_price)
    return money(Decimal(str(unit_cost or 0)) * (1 + Decimal(str(margin_pct or 0)) / 100))


def line_total(line: dict) -> Decimal:
    return money(Decimal(str(line["qty"])) * Decimal(str(line["unit_price"])))


def line_cost(line: dict) -> Decimal:
    return money(Decimal(str(line["qty"])) * Decimal(str(line["unit_cost"])))


def totals(lines: list[dict], tax_rate, deposit_pct) -> dict:
    """Totals for a set of lines (one option plus the add-ons the client picked)."""
    by_kind = {"material": Decimal(0), "labor": Decimal(0), "equipment": Decimal(0), "fee": Decimal(0)}
    subtotal = taxable = cost = Decimal(0)
    for ln in lines:
        t = line_total(ln)
        subtotal += t
        by_kind[ln.get("kind", "material")] = by_kind.get(ln.get("kind", "material"), Decimal(0)) + t
        cost += line_cost(ln)
        if ln.get("taxable", True):
            taxable += t
    tax = money(taxable * Decimal(str(tax_rate or 0)) / 100)
    total = money(subtotal + tax)
    profit = money(subtotal - cost)
    return {"materials": float(by_kind["material"] + by_kind["equipment"]), "labor": float(by_kind["labor"]), "fees": float(by_kind["fee"]),
            "subtotal": float(subtotal), "tax": float(tax), "total": float(total), "cost": float(money(cost)),
            "profit": float(profit), "marginPct": float(round(profit / subtotal * 100, 1)) if subtotal else 0.0,
            "deposit": float(money(total * Decimal(str(deposit_pct or 0)) / 100))}
