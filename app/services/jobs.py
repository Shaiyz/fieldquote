"""Jobs (from approved quotes), job costing, change orders and invoices."""
from decimal import Decimal

from sqlalchemy import text

from app import config, db
from app.security import new_token
from app.services import pricing
from app.util import f, iso, money, number


def create_from_quote(c, b: dict, q: dict, lines: list[dict], t: dict):
    n = db.next_number(c, b["id"], "job")
    job_id = c.execute(text("""INSERT INTO jobs (business_id, number, quote_id, client_id, title, quoted_total, quoted_cost)
                               VALUES (:b, :n, :q, :c, :t, :tot, :cost) RETURNING id"""),
                       {"b": b["id"], "n": n, "q": q["id"], "c": q["client_id"], "t": q["title"], "tot": t["total"], "cost": t["cost"]}).scalar_one()
    c.execute(text("UPDATE payments SET job_id = :j WHERE quote_id = :q AND job_id IS NULL"), {"j": job_id, "q": q["id"]})
    return job_id


def co_lines(co: dict) -> list[dict]:
    return [{"kind": ln.get("kind", "material"), "qty": ln["qty"], "unit_price": ln["unit_price"], "unit_cost": ln.get("unit_cost", 0),
             "taxable": ln.get("taxable", True)} for ln in co["lines"]]


def co_totals(co: dict, b: dict) -> dict:
    """Taxed at the job's quote rate, the same as the invoice."""
    rate = db.row("SELECT q.tax_rate FROM jobs j JOIN quotes q ON q.id = j.quote_id WHERE j.id = :j", j=co["job_id"])
    return pricing.totals(co_lines(co), rate["tax_rate"] if rate else b["tax_rate"], 0)


def change_order_out(co: dict, b: dict, internal: bool = True) -> dict:
    t = co_totals(co, b)
    if not internal:
        t = {k: v for k, v in t.items() if k not in ("cost", "profit", "marginPct", "deposit")}
    lines = [{"name": ln["name"], "qty": ln["qty"], "unit": ln.get("unit", "ea"), "unitPrice": ln["unit_price"],
              "total": float(money(Decimal(str(ln["qty"])) * Decimal(str(ln["unit_price"])))), "kind": ln.get("kind", "material"),
              **({"unitCost": ln.get("unit_cost", 0)} if internal else {})} for ln in co["lines"]]
    out = {"id": str(co["id"]), "number": f"CO-{co['number']}", "title": co["title"], "reason": co["reason"], "status": co["status"],
           "lines": lines, "totals": t, "approvedAt": iso(co["approved_at"]), "createdAt": iso(co["created_at"])}
    if internal:
        out["publicUrl"] = f"{config.SITE_URL}/co/{co['public_token']}"
    return out


def costing(job: dict, b: dict) -> dict:
    """Quoted vs actual. Contract = approved quote + approved change orders. Budget = what those lines should cost."""
    cos = db.rows("SELECT * FROM change_orders WHERE job_id = :j AND status = 'approved'", j=job["id"])
    co_total = sum(co_totals(co, b)["total"] for co in cos)
    co_cost = sum(co_totals(co, b)["cost"] for co in cos)
    spent = db.rows("SELECT kind, coalesce(sum(amount), 0) AS amount, coalesce(sum(hours), 0) AS hours FROM job_expenses WHERE job_id = :j GROUP BY kind",
                    j=job["id"])
    actual = sum(float(s["amount"]) for s in spent)
    contract = float(job["quoted_total"]) + co_total
    budget = float(job["quoted_cost"]) + co_cost
    tax = 0.0
    # Profit is on the pre-tax price: remove the tax the client pays from the contract value.
    q = db.row("SELECT tax_rate FROM quotes WHERE id = :q", q=job["quote_id"])
    if q and float(q["tax_rate"]):
        from app.services import quotes as Q
        qq = Q.load(job["quote_id"], b["id"])
        tax = pricing.totals(Q.chosen_lines(qq), qq["tax_rate"], 0)["tax"] + sum(co_totals(co, b)["tax"] for co in cos)
    revenue = contract - tax
    profit = revenue - actual
    return {"contract": round(contract, 2), "changeOrders": round(co_total, 2), "budgetCost": round(budget, 2), "actualCost": round(actual, 2),
            "remainingBudget": round(budget - actual, 2), "profit": round(profit, 2),
            "marginPct": round(profit / revenue * 100, 1) if revenue else 0.0,
            "quotedMarginPct": round((revenue - budget) / revenue * 100, 1) if revenue else 0.0,
            "byKind": {s["kind"]: {"amount": f(s["amount"]), "hours": f(s["hours"])} for s in spent},
            "overBudget": actual > budget}


def invoice_lines(c, job: dict, b: dict) -> list[dict]:
    """Approved option + chosen add-ons + approved change orders, with the deposit and other payments credited later."""
    from app.services import quotes as Q
    q = Q.load(job["quote_id"], b["id"])
    lines = [{"name": ln["name"], "qty": float(ln["qty"]), "unit": ln["unit"], "unit_price": float(ln["unit_price"]), "kind": ln["kind"],
              "taxable": ln["taxable"], "unit_cost": float(ln["unit_cost"])} for ln in Q.chosen_lines(q)]
    for co in c.execute(text("SELECT * FROM change_orders WHERE job_id = :j AND status = 'approved' ORDER BY number"), {"j": job["id"]}).mappings():
        for ln in co["lines"]:
            lines.append({"name": f"CO-{co['number']}: {ln['name']}", "qty": ln["qty"], "unit": ln.get("unit", "ea"), "unit_price": ln["unit_price"],
                          "kind": ln.get("kind", "material"), "taxable": ln.get("taxable", True), "unit_cost": ln.get("unit_cost", 0)})
    return lines


def create_invoice(c, job: dict, b: dict, due_days: int = 14) -> dict:
    lines = invoice_lines(c, job, b)
    t = pricing.totals(lines, db_tax(c, job), 0)
    n = db.next_number(c, b["id"], "invoice")
    import json
    return dict(c.execute(text("""INSERT INTO invoices (business_id, number, job_id, client_id, status, currency, lines, subtotal, tax, total,
                                      public_token, due_date)
                                  VALUES (:b, :n, :j, :c, 'draft', :cur, CAST(:l AS jsonb), :s, :tax, :tot, :tok, current_date + :d) RETURNING *"""),
                             {"b": b["id"], "n": n, "j": job["id"], "c": job["client_id"], "cur": b["currency"], "l": json.dumps(lines),
                              "s": t["subtotal"], "tax": t["tax"], "tot": t["total"], "tok": new_token(18), "d": due_days}).mappings().one())


def db_tax(c, job: dict):
    return c.execute(text("SELECT tax_rate FROM quotes WHERE id = :q"), {"q": job["quote_id"]}).scalar_one()


def invoice_out(inv: dict, internal: bool = True) -> dict:
    with db.engine.connect() as c:
        from app.services.payments import paid_for_job
        paid = float(paid_for_job(c, inv["job_id"]))
    pays = db.rows("SELECT purpose, provider, amount, paid_at FROM payments WHERE job_id = :j AND status = 'paid' ORDER BY paid_at", j=inv["job_id"])
    client = db.row("SELECT name, email, phone, address FROM clients WHERE id = :c", c=inv["client_id"]) if inv["client_id"] else None
    out = {"id": str(inv["id"]), "number": number("INV", inv["number"]), "status": inv["status"], "currency": inv["currency"],
           "lines": [{"name": ln["name"], "qty": ln["qty"], "unit": ln["unit"], "unitPrice": ln["unit_price"],
                      "total": float(money(Decimal(str(ln["qty"])) * Decimal(str(ln["unit_price"]))))} for ln in inv["lines"]],
           "subtotal": f(inv["subtotal"]), "tax": f(inv["tax"]), "total": f(inv["total"]), "paid": round(paid, 2),
           "balance": round(max(0.0, float(inv["total"]) - paid), 2), "dueDate": iso(inv["due_date"]), "issuedAt": iso(inv["issued_at"]),
           "payments": [{"purpose": p["purpose"], "method": p["provider"], "amount": f(p["amount"]), "paidAt": iso(p["paid_at"])} for p in pays],
           "client": client}
    if internal:
        from app.services.followups import history
        out.update({"jobId": str(inv["job_id"]), "publicUrl": f"{config.SITE_URL}/i/{inv['public_token']}",
                    "remindersPaused": inv["reminders_paused"], "reminders": history("invoice", inv["id"])})
    return out
