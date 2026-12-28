"""Starter price books per trade, so a new company can quote on day one. Prices are typical US figures to edit, not
advice; SAR/AED/CAD books are converted and rounded."""
from sqlalchemy import text

# (name, category, kind, unit, unit_cost, unit_price or None, aliases, taxable)
BOOKS = {
    "hvac": [
        ("Labor: HVAC technician", "Labor", "labor", "hr", 45, 125, ["labor", "tech hour", "service hour"], False),
        ("Diagnostic / service call", "Service", "fee", "ea", 0, 89, ["service call", "trip charge", "diagnostic"], False),
        ("3 ton 16 SEER condenser", "Equipment", "equipment", "ea", 2100, None, ["condenser", "ac unit", "outdoor unit", "3 ton ac"], True),
        ("Gas furnace 80k BTU 96% AFUE", "Equipment", "equipment", "ea", 1650, None, ["furnace", "gas furnace"], True),
        ("Evaporator coil 3 ton", "Equipment", "equipment", "ea", 650, None, ["coil", "evap coil", "a-coil"], True),
        ("Heat pump 3 ton", "Equipment", "equipment", "ea", 2900, None, ["heat pump"], True),
        ("Refrigerant R-410A", "Materials", "material", "lb", 18, 85, ["freon", "refrigerant", "410a"], True),
        ("Capacitor 45/5 MFD", "Parts", "material", "ea", 14, 195, ["capacitor", "cap"], True),
        ("Contactor 2 pole 40A", "Parts", "material", "ea", 18, 210, ["contactor"], True),
        ("Line set 3/8 x 3/4, 25 ft", "Materials", "material", "ea", 140, None, ["line set", "lineset"], True),
        ("Smart thermostat", "Parts", "material", "ea", 160, 349, ["thermostat", "nest", "ecobee"], True),
        ("Air filter 16x25x1 MERV 11", "Parts", "material", "ea", 9, 29, ["filter", "air filter"], True),
        ("Duct cleaning, whole home", "Service", "fee", "ea", 120, 449, ["duct cleaning"], False),
        ("Equipment haul-away", "Service", "fee", "ea", 25, 150, ["haul away", "disposal", "old unit removal"], False),
        ("Permit", "Fees", "fee", "ea", 150, 250, ["permit"], False),
    ],
    "plumbing": [
        ("Labor: plumber", "Labor", "labor", "hr", 40, 115, ["labor", "plumber hour"], False),
        ("Service call", "Service", "fee", "ea", 0, 79, ["service call", "trip charge"], False),
        ("Water heater 50 gal gas", "Equipment", "equipment", "ea", 950, None, ["water heater", "tank", "50 gallon"], True),
        ("Tankless water heater", "Equipment", "equipment", "ea", 1450, None, ["tankless"], True),
        ("Toilet, standard", "Fixtures", "material", "ea", 180, 395, ["toilet"], True),
        ("Kitchen faucet", "Fixtures", "material", "ea", 140, 325, ["faucet", "kitchen faucet"], True),
        ("Garbage disposal 3/4 HP", "Fixtures", "material", "ea", 160, 389, ["disposal", "garbage disposal"], True),
        ("PEX pipe 3/4 in", "Materials", "material", "ft", 1.2, 4.5, ["pex", "pipe"], True),
        ("Copper pipe 3/4 in", "Materials", "material", "ft", 6, 14, ["copper"], True),
        ("Shutoff valve", "Parts", "material", "ea", 12, 65, ["shutoff", "valve", "angle stop"], True),
        ("Drain cleaning (snake)", "Service", "fee", "ea", 20, 225, ["drain cleaning", "snake", "clog"], False),
        ("Hydro jetting", "Service", "fee", "ea", 80, 495, ["hydro jet", "jetting"], False),
        ("Sump pump 1/2 HP", "Equipment", "equipment", "ea", 210, None, ["sump pump"], True),
        ("Permit", "Fees", "fee", "ea", 120, 200, ["permit"], False),
    ],
    "electrical": [
        ("Labor: electrician", "Labor", "labor", "hr", 45, 120, ["labor", "electrician hour"], False),
        ("Service call", "Service", "fee", "ea", 0, 89, ["service call"], False),
        ("Panel upgrade 200A", "Equipment", "equipment", "ea", 1400, None, ["panel", "panel upgrade", "200 amp"], True),
        ("Breaker 20A single pole", "Parts", "material", "ea", 9, 45, ["breaker"], True),
        ("GFCI outlet", "Parts", "material", "ea", 18, 95, ["gfci", "outlet"], True),
        ("Standard outlet / switch", "Parts", "material", "ea", 4, 55, ["receptacle", "switch"], True),
        ("Recessed LED light 6 in", "Fixtures", "material", "ea", 22, 145, ["can light", "recessed", "pot light"], True),
        ("Ceiling fan install", "Service", "fee", "ea", 0, 225, ["ceiling fan"], False),
        ("EV charger Level 2 (hardwired)", "Equipment", "equipment", "ea", 550, None, ["ev charger", "car charger"], True),
        ("Romex 12/2", "Materials", "material", "ft", 0.9, 3.5, ["wire", "romex"], True),
        ("Whole-home surge protector", "Parts", "material", "ea", 120, 395, ["surge protector"], True),
        ("Permit", "Fees", "fee", "ea", 150, 250, ["permit"], False),
    ],
    "roofing": [
        ("Labor: roofing crew", "Labor", "labor", "hr", 35, 85, ["labor", "crew hour"], False),
        ("Architectural shingles", "Materials", "material", "sq", 120, None, ["shingles", "architectural"], True),
        ("Tear-off and disposal", "Service", "fee", "sq", 40, 95, ["tear off", "tear-off", "remove roof"], False),
        ("Synthetic underlayment", "Materials", "material", "sq", 18, None, ["underlayment", "felt"], True),
        ("Ice and water shield", "Materials", "material", "roll", 75, None, ["ice and water"], True),
        ("Drip edge", "Materials", "material", "ft", 1.1, 3.5, ["drip edge"], True),
        ("Ridge vent", "Materials", "material", "ft", 3.5, 9, ["ridge vent"], True),
        ("Plywood decking replacement", "Materials", "material", "sheet", 38, 110, ["decking", "plywood", "osb"], True),
        ("Pipe boot / flashing", "Parts", "material", "ea", 12, 85, ["pipe boot", "flashing"], True),
        ("Dumpster rental", "Fees", "fee", "ea", 450, 650, ["dumpster"], False),
        ("Roof inspection", "Service", "fee", "ea", 0, 199, ["inspection"], False),
        ("Permit", "Fees", "fee", "ea", 200, 300, ["permit"], False),
    ],
    "remodeling": [
        ("Labor: carpenter", "Labor", "labor", "hr", 40, 95, ["labor", "carpenter"], False),
        ("Demolition", "Service", "fee", "sqft", 2, 6, ["demo", "demolition"], False),
        ("Drywall hang and finish", "Service", "material", "sqft", 1.5, 4.25, ["drywall", "sheetrock"], True),
        ("Interior paint", "Service", "material", "sqft", 0.8, 3.5, ["paint", "painting"], True),
        ("Luxury vinyl plank flooring", "Materials", "material", "sqft", 3, 8.5, ["lvp", "vinyl plank", "flooring"], True),
        ("Porcelain tile installed", "Materials", "material", "sqft", 6, 18, ["tile"], True),
        ("Quartz countertop", "Materials", "material", "sqft", 45, 95, ["quartz", "countertop"], True),
        ("Kitchen cabinets (mid-range)", "Materials", "material", "lf", 220, None, ["cabinets"], True),
        ("Bathroom vanity 36 in", "Fixtures", "material", "ea", 450, 950, ["vanity"], True),
        ("Shower tile surround", "Service", "material", "ea", 1400, 3800, ["shower surround"], True),
        ("Dumpster rental", "Fees", "fee", "ea", 450, 650, ["dumpster"], False),
        ("Permit", "Fees", "fee", "ea", 250, 400, ["permit"], False),
    ],
}
BOOKS["other"] = BOOKS["remodeling"][:1] + [("Service call", "Service", "fee", "ea", 0, 89, ["service call"], False)]
RATE = {"USD": 1, "CAD": 1.35, "SAR": 3.75, "AED": 3.67}


def _conv(v, rate):
    if v is None:
        return None
    x = v * rate
    return round(x) if x >= 20 else round(x, 2)


def add_starter(c, business_id, trade: str, currency: str) -> int:
    rate = RATE.get(currency, 1)
    items = BOOKS.get(trade, BOOKS["other"])
    for name, cat, kind, unit, cost, price, aliases, taxable in items:
        c.execute(text("""INSERT INTO price_items (business_id, name, category, kind, unit, unit_cost, unit_price, aliases, taxable)
                          VALUES (:b, :n, :c, :k, :u, :cost, :p, :a, :t)"""),
                  {"b": business_id, "n": name, "c": cat, "k": kind, "u": unit, "cost": _conv(cost, rate), "p": _conv(price, rate),
                   "a": aliases, "t": taxable})
    return len(items)
