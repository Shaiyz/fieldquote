"""Quote and invoice PDFs (fpdf2, DejaVu font so accents and Arabic names print; shaping when uharfbuzz is installed)."""
from pathlib import Path

from fpdf import FPDF

FONTS = Path(__file__).resolve().parents[2] / "assets" / "fonts"
INK, MUTED, BRAND = (30, 41, 36), (110, 120, 115), (21, 94, 75)


def _doc() -> FPDF:
    pdf = FPDF(format="Letter")
    pdf.set_auto_page_break(True, 18)
    pdf.add_font("DejaVu", "", str(FONTS / "DejaVuSans.ttf"))
    pdf.add_font("DejaVu", "B", str(FONTS / "DejaVuSans-Bold.ttf"))
    try:
        pdf.set_text_shaping(True)
    except Exception:
        pass
    pdf.add_page()
    return pdf


def _money(cur: str, v) -> str:
    return f"{cur} {float(v or 0):,.2f}"


def _header(pdf: FPDF, b: dict, title: str, number: str, sub: list[str]):
    pdf.set_font("DejaVu", "B", 18)
    pdf.set_text_color(*BRAND)
    pdf.cell(0, 9, b["name"], new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("DejaVu", "", 9)
    pdf.set_text_color(*MUTED)
    contact = " · ".join(x for x in (b.get("phone"), b.get("email"), b.get("address"), f"License {b['license_no']}" if b.get("license_no") else None) if x)
    if contact:
        pdf.multi_cell(0, 5, contact, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)
    pdf.set_font("DejaVu", "B", 14)
    pdf.set_text_color(*INK)
    pdf.cell(0, 8, f"{title} {number}", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("DejaVu", "", 9)
    pdf.set_text_color(*MUTED)
    for s in sub:
        pdf.cell(0, 5, s, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(3)


def _table(pdf: FPDF, cur: str, lines: list[dict]):
    w = pdf.w - pdf.l_margin - pdf.r_margin
    cols = (w * 0.55, w * 0.12, w * 0.16, w * 0.17)
    pdf.set_font("DejaVu", "B", 9)
    pdf.set_fill_color(240, 244, 241)
    pdf.set_text_color(*INK)
    for c, h in zip(cols, ("Item", "Qty", "Price", "Total")):
        pdf.cell(c, 7, h, fill=True, align="L" if h == "Item" else "R")
    pdf.ln()
    pdf.set_font("DejaVu", "", 9)
    for ln in lines:
        y = pdf.get_y()
        pdf.multi_cell(cols[0], 6, ln["name"], new_x="RIGHT", new_y="TOP")
        h = max(6, pdf.get_y() - y) if pdf.get_y() > y else 6
        pdf.set_xy(pdf.l_margin + cols[0], y)
        qty = f"{float(ln['qty']):g} {ln.get('unit') or ''}".strip()
        for c, v in zip(cols[1:], (qty, _money(cur, ln["unitPrice"]), _money(cur, ln["total"]))):
            pdf.cell(c, 6, v, align="R")
        pdf.set_y(max(pdf.get_y() + 6, y + h))
        pdf.set_draw_color(225, 230, 227)
        pdf.line(pdf.l_margin, pdf.get_y(), pdf.l_margin + w, pdf.get_y())


def _totals(pdf: FPDF, rows: list[tuple[str, str, bool]]):
    w = pdf.w - pdf.l_margin - pdf.r_margin
    pdf.ln(2)
    for label, value, bold in rows:
        pdf.set_font("DejaVu", "B" if bold else "", 11 if bold else 9)
        pdf.cell(w - 45, 6, label, align="R")
        pdf.cell(45, 6, value, align="R", new_x="LMARGIN", new_y="NEXT")


def quote(b: dict, q: dict) -> bytes:
    pdf = _doc()
    sub = [x for x in (q["client"]["name"] if q.get("client") else None, q["client"].get("address") if q.get("client") else None,
                       f"Valid until {q['validUntil']}" if q.get("validUntil") else None) if x]
    _header(pdf, b, "Estimate", q["number"], sub)
    pdf.set_font("DejaVu", "B", 12)
    pdf.set_text_color(*INK)
    pdf.cell(0, 7, q["title"], new_x="LMARGIN", new_y="NEXT")
    if q.get("scope"):
        pdf.set_font("DejaVu", "", 9)
        pdf.multi_cell(0, 5, q["scope"], new_x="LMARGIN", new_y="NEXT")
    for o in q["options"]:
        if q.get("selectedOptionId") and o["id"] != q["selectedOptionId"]:
            continue
        pdf.ln(4)
        pdf.set_font("DejaVu", "B", 11)
        label = o["name"] if o["tier"] == "single" else f"{o['tier'].title()}: {o['name']}"
        pdf.cell(0, 7, label, new_x="LMARGIN", new_y="NEXT")
        if o.get("description"):
            pdf.set_font("DejaVu", "", 9)
            pdf.multi_cell(0, 5, o["description"], new_x="LMARGIN", new_y="NEXT")
        _table(pdf, q["currency"], o["lines"])
        t = o["totals"]
        _totals(pdf, [("Subtotal", _money(q["currency"], t["subtotal"]), False), ("Tax", _money(q["currency"], t["tax"]), False),
                      ("Total", _money(q["currency"], t["total"]), True), (f"Deposit ({q['depositPct']:g}%)", _money(q["currency"], t["deposit"]), False)])
    if q.get("addons"):
        pdf.ln(4)
        pdf.set_font("DejaVu", "B", 11)
        pdf.cell(0, 7, "Optional add-ons", new_x="LMARGIN", new_y="NEXT")
        _table(pdf, q["currency"], q["addons"])
    if b.get("terms"):
        pdf.ln(6)
        pdf.set_font("DejaVu", "", 8)
        pdf.set_text_color(*MUTED)
        pdf.multi_cell(0, 4, b["terms"])
    return bytes(pdf.output())


def invoice(b: dict, inv: dict) -> bytes:
    pdf = _doc()
    c = inv.get("client") or {}
    _header(pdf, b, "Invoice", inv["number"], [x for x in (c.get("name"), c.get("address"), f"Due {inv['dueDate']}" if inv.get("dueDate") else None) if x])
    _table(pdf, inv["currency"], inv["lines"])
    cur = inv["currency"]
    _totals(pdf, [("Subtotal", _money(cur, inv["subtotal"]), False), ("Tax", _money(cur, inv["tax"]), False), ("Total", _money(cur, inv["total"]), True),
                  ("Paid", "- " + _money(cur, inv["paid"]), False), ("Balance due", _money(cur, inv["balance"]), True)])
    if b.get("bank_details"):
        pdf.ln(6)
        pdf.set_font("DejaVu", "B", 9)
        pdf.cell(0, 5, "Pay by bank transfer", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("DejaVu", "", 9)
        pdf.multi_cell(0, 5, b["bank_details"])
    return bytes(pdf.output())
