"""Core extraction, number parsing, date resolution, FIFO ledger math, and phonetic name matching."""
from __future__ import annotations

import datetime
import json
import math
import re
import sqlite3
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple
from zoneinfo import ZoneInfo

IST = ZoneInfo("Asia/Kolkata")

VALID_INTENTS = {
    "add_entry",
    "record_payment",
    "query_total",
    "query_customer",
    "remind_overdue",
    "fix_last",
    "confirm_yes",
    "confirm_no",
    "cancel",
    "unknown",
}
VALID_LANGS = {"kn", "hi", "mr", "ta", "en"}


def get_today_ist() -> str:
    return datetime.datetime.now(IST).date().isoformat()


def add_days_iso(iso_date: str, days: int) -> str:
    dt = datetime.date.fromisoformat(iso_date)
    return (dt + datetime.timedelta(days=days)).isoformat()


def diff_days_iso(from_iso: str, to_iso: str) -> int:
    d1 = datetime.date.fromisoformat(from_iso)
    d2 = datetime.date.fromisoformat(to_iso)
    return (d2 - d1).days


UNIT_WORDS: Dict[str, int] = {
    "ek": 1, "yek": 1, "one": 1, "ondu": 1, "onnu": 1,
    "do": 2, "don": 2, "two": 2, "eradu": 2, "rendu": 2,
    "teen": 3, "tin": 3, "three": 3, "mooru": 3, "moonu": 3,
    "chaar": 4, "char": 4, "four": 4, "naalku": 4, "naalu": 4,
    "paanch": 5, "panch": 5, "paach": 5, "five": 5, "aidu": 5, "anju": 5,
    "chhe": 6, "che": 6, "saha": 6, "six": 6, "aaru": 6,
    "saat": 7, "sat": 7, "seven": 7, "elu": 7, "yelu": 7, "ezhu": 7,
    "aath": 8, "ath": 8, "eight": 8, "entu": 8, "ettu": 8,
    "nau": 9, "nav": 9, "nine": 9, "ombattu": 9, "ombadhu": 9,
    "das": 10, "daha": 10, "ten": 10, "hattu": 10, "paththu": 10, "pathu": 10,
    "bees": 20, "twenty": 20, "ippattu": 20, "irubadhu": 20,
    "pachchees": 25, "tees": 30, "thirty": 30, "chaalis": 40, "forty": 40,
    "pachaas": 50, "pachas": 50, "pannaas": 50, "fifty": 50, "aivattu": 50, "aimbadhu": 50, "aimbathu": 50,
    "saath": 60, "sattar": 70, "assi": 80, "nabbe": 90,
    "shambhar": 100, "nooru": 100, "nuru": 100,
    "innuru": 200, "irunooru": 200, "munnuru": 300,
    "ainuru": 500, "ainooru": 500, "saavira": 1000, "aayiram": 1000,
}

MULTIPLIERS: Dict[str, int] = {
    "sau": 100, "so": 100, "hundred": 100, "she": 100,
    "hazaar": 1000, "hajar": 1000, "thousand": 1000, "saavira": 1000, "aayiram": 1000,
    "lakh": 100000, "lakhs": 100000,
}


def extract_amount(raw_text: str) -> Optional[int]:
    if not raw_text:
        return None
    cleaned = re.sub(r"₹", " ", raw_text.lower())
    cleaned = re.sub(r"\b(rs\.?|rupaye|rupayi|rupees|rupee|rupaya|rupiye)\b", " ", cleaned)
    cleaned = cleaned.replace(",", "")

    if re.search(r"\b(dhedh|dedh)\s*(sau|so|hundred)\b", cleaned):
        return 150
    if re.search(r"\b(dhai|adayi)\s*(sau|so|hundred)\b", cleaned):
        return 250
    saade = re.search(r"\bsaade\s+([a-z0-9]+)\s*(sau|so|hazaar|hajar)\b", cleaned)
    if saade:
        tok, mult_tok = saade.group(1), saade.group(2)
        base = UNIT_WORDS.get(tok) if tok in UNIT_WORDS else (int(tok) if tok.isdigit() else None)
        mult = MULTIPLIERS.get(mult_tok)
        if base is not None and mult is not None:
            return int(round((base + 0.5) * mult))

    m_dig_mult = re.search(r"(-?\d+)\s*(sau|so|hundred|hazaar|hajar|thousand|lakh)", cleaned)
    if m_dig_mult:
        return int(m_dig_mult.group(1)) * MULTIPLIERS[m_dig_mult.group(2)]

    m_dig = re.search(r"-?\d+", cleaned)
    if m_dig:
        return int(m_dig.group(0))

    tokens = re.findall(r"[a-z]+", cleaned)
    total = 0
    current = 0
    found = False
    for tok in tokens:
        if tok in UNIT_WORDS:
            current += UNIT_WORDS[tok]
            found = True
        elif tok in MULTIPLIERS:
            mult = MULTIPLIERS[tok]
            if current == 0:
                current = 1
            if mult >= 1000:
                total += current * mult
                current = 0
            else:
                current *= mult
            found = True
        elif found and tok not in ("and", "aur"):
            break
    if not found:
        return None
    res = total + current
    return res if res > 0 else None


WEEKDAY_MAP: Dict[str, int] = {
    "monday": 0, "somvar": 0, "somwar": 0, "somavara": 0, "thingal": 0,
    "tuesday": 1, "mangalvar": 1, "mangalwar": 1, "mangalavara": 1, "chevvai": 1,
    "wednesday": 2, "budhvar": 2, "budhwar": 2, "budhavara": 2, "budhan": 2,
    "thursday": 3, "guruvar": 3, "guruwar": 3, "guruvara": 3, "viyazhan": 3,
    "friday": 4, "shukravar": 4, "shukrawar": 4, "shukravara": 4, "velli": 4,
    "saturday": 5, "shanivar": 5, "shaniwar": 5, "shanivara": 5, "sani": 5,
    "sunday": 6, "ravivar": 6, "raviwar": 6, "bhanuvara": 6, "gnayiru": 6,
}


def resolve_relative_date(text: str, intent: str, today_iso: Optional[str] = None) -> Optional[str]:
    today_str = today_iso or get_today_ist()
    lower = text.lower()

    m_iso = re.search(r"\b(\d{4}-\d{2}-\d{2})\b", lower)
    if m_iso:
        return m_iso.group(1)
    if re.search(r"\b(aaj|today|ivattu|indru|innaiku)\b", lower):
        return today_str
    if re.search(r"\b(tomorrow|nale|naale|naalai|udya)\b", lower):
        return add_days_iso(today_str, 1)
    if re.search(r"\b(yesterday|ninne|netru|kaal)\b", lower):
        return add_days_iso(today_str, -1)
    if re.search(r"\bkal\b", lower):
        return add_days_iso(today_str, -1 if intent in ("record_payment", "fix_last") else 1)
    if re.search(r"\b(parso|parson|parwa|naaliddu)\b", lower):
        return add_days_iso(today_str, -2 if intent == "record_payment" else 2)
    if re.search(r"\b(agle\s+hafte|next\s+week|mundina\s+vaara)\b", lower):
        return add_days_iso(today_str, 7)
    if re.search(r"\b(mahine\s+ke\s+end|month\s+end)\b", lower):
        dt = datetime.date.fromisoformat(today_str)
        next_month = dt.replace(day=28) + datetime.timedelta(days=4)
        last_day = next_month - datetime.timedelta(days=next_month.day)
        return last_day.isoformat()

    dt = datetime.date.fromisoformat(today_str)
    cur_dow = dt.weekday()  # Monday=0..Sunday=6
    for word, target_dow in WEEKDAY_MAP.items():
        if re.search(rf"\b{word}\b", lower):
            delta = (target_dow - cur_dow) % 7
            if delta == 0:
                delta = 7
            return add_days_iso(today_str, delta)
    return None


def jaro_winkler(s1: str, s2: str) -> float:
    a, b = s1.lower().strip(), s2.lower().strip()
    if a == b:
        return 1.0
    if not a or not b:
        return 0.0
    match_dist = max(0, max(len(a), len(b)) // 2 - 1)
    a_m = [False] * len(a)
    b_m = [False] * len(b)
    matches = 0
    for i, ch in enumerate(a):
        start = max(0, i - match_dist)
        end = min(i + match_dist + 1, len(b))
        for j in range(start, end):
            if not b_m[j] and ch == b[j]:
                a_m[i] = True
                b_m[j] = True
                matches += 1
                break
    if matches == 0:
        return 0.0
    k = 0
    transpositions = 0
    for i, matched in enumerate(a_m):
        if not matched:
            continue
        while not b_m[k]:
            k += 1
        if a[i] != b[k]:
            transpositions += 1
        k += 1
    jaro = (matches / len(a) + matches / len(b) + (matches - transpositions / 2) / matches) / 3.0
    prefix = 0
    for i in range(min(4, len(a), len(b))):
        if a[i] == b[i]:
            prefix += 1
        else:
            break
    return jaro + prefix * 0.1 * (1.0 - jaro)


def double_metaphone_indian(s: str) -> Tuple[str, str]:
    t = s.lower().strip()
    for src, dst in [("ph", "f"), ("bh", "b"), ("dh", "d"), ("th", "t"), ("kh", "k"), ("gh", "g"), ("sh", "s"), ("aa", "a"), ("ee", "i"), ("oo", "u"), ("v", "w")]:
        t = t.replace(src, dst)
    t = re.sub(r"[^a-z]", "", t)
    if not t:
        return ("", "")
    p: List[str] = []
    for i, ch in enumerate(t):
        if i == 0 and ch in "aeiou":
            p.append("A")
        elif ch in "aeiou":
            continue
        elif i > 0 and ch == t[i - 1]:
            continue
        elif ch in ("c", "k", "q"):
            p.append("K")
        elif ch in ("p", "b", "f"):
            p.append("P")
        elif ch in ("t", "d"):
            p.append("T")
        elif ch in ("s", "z"):
            p.append("S")
        else:
            p.append(ch.upper())
    key = "".join(p)[:8]
    return (key, key)


def match_customer_name(query: str, customers: List[Dict[str, Any]]) -> Dict[str, Any]:
    clean = query.strip()
    if not clean:
        return {"status": "new_customer", "customer": None, "candidates": []}
    q_low = clean.lower()

    scored: List[Dict[str, Any]] = []
    for c in customers:
        terms = [(c["name"], True)] + [(a, True) for a in c.get("aliases", [])]
        first_tok = c["name"].split()[0]
        if first_tok.lower() != c["name"].lower():
            terms.append((first_tok, False))
        best = 0.0
        for term, is_full in terms:
            t_low = term.lower().strip()
            if q_low == t_low and is_full:
                best = 1.0
                break
            jw = jaro_winkler(q_low, t_low)
            pk1, _ = double_metaphone_indian(q_low)
            pk2, _ = double_metaphone_indian(t_low)
            ph = 1.0 if (pk1 and pk1 == pk2) else jaro_winkler(pk1, pk2)
            comb = 0.65 * jw + 0.35 * ph
            if not is_full and q_low == t_low:
                comb = 0.90
            elif t_low.startswith(q_low) and len(q_low) >= 4 and len(t_low) - len(q_low) <= 5:
                comb = max(comb, 0.89)
            best = max(best, comb)
        scored.append({"customer": c, "score": round(best, 4)})

    scored.sort(key=lambda x: x["score"], reverse=True)
    top = scored[0]
    runner = scored[1] if len(scored) > 1 else None

    if top["score"] == 1.0 and (not runner or runner["score"] < 0.99):
        return {"status": "resolved", "customer": top["customer"], "candidates": scored[:3]}

    prefix_collisions = [
        item for item in scored
        if item["customer"]["name"].lower().startswith(q_low)
        or any(a.lower().startswith(q_low) for a in item["customer"].get("aliases", []))
    ]
    if len(prefix_collisions) >= 2 and len(q_low) >= 4:
        return {"status": "ambiguous", "customer": None, "candidates": prefix_collisions[:2]}

    if top["score"] >= 0.92 and (not runner or top["score"] - runner["score"] > 0.05):
        return {"status": "resolved", "customer": top["customer"], "candidates": scored[:3]}
    if runner and top["score"] >= 0.72 and (top["score"] - runner["score"] <= 0.05):
        return {"status": "ambiguous", "customer": None, "candidates": [top, runner]}
    if top["score"] >= 0.80 and (not runner or top["score"] - runner["score"] > 0.05):
        return {"status": "resolved", "customer": top["customer"], "candidates": scored[:3]}
    return {"status": "new_customer", "customer": None, "candidates": scored[:2]}


def compute_customer_balance_fifo(entries: List[Dict[str, Any]], today_iso: Optional[str] = None) -> Dict[str, Any]:
    today_str = today_iso or get_today_ist()
    valid = [e for e in entries if e.get("confirmed") == 1 and e.get("voided") == 0]
    valid.sort(key=lambda e: (e.get("created_at", ""), e.get("id", 0)))

    total_udhaar = 0
    total_payment = 0
    udhaars: List[Dict[str, Any]] = []
    for e in valid:
        if e["type"] == "udhaar":
            total_udhaar += int(e["amount"])
            udhaars.append({"remaining": int(e["amount"]), "due_date": e.get("due_date")})
        else:
            total_payment += int(e["amount"])

    balance = total_udhaar - total_payment
    pool = total_payment
    for u in udhaars:
        if pool <= 0:
            break
        applied = min(u["remaining"], pool)
        u["remaining"] -= applied
        pool -= applied

    overdue_amount = 0
    days_late = 0
    if balance > 0:
        for u in udhaars:
            if u["remaining"] > 0 and u["due_date"] and u["due_date"] < today_str:
                overdue_amount += u["remaining"]
                days_late = max(days_late, diff_days_iso(u["due_date"], today_str))

    return {
        "balance": balance,
        "overdue_amount": overdue_amount,
        "is_overdue": overdue_amount > 0 and balance > 0,
        "days_late": days_late,
    }


def validate_extracted_schema(payload: Any) -> Dict[str, Any]:
    """Strict schema validator matching Pydantic v2 contract."""
    if not isinstance(payload, dict):
        raise ValueError("Payload must be a JSON object")
    intent = payload.get("intent")
    if intent not in VALID_INTENTS:
        raise ValueError(f"Invalid intent: {intent}")
    lang = payload.get("language")
    if lang not in VALID_LANGS:
        raise ValueError(f"Invalid language: {lang}")
    amount = payload.get("amount")
    if amount is not None and (not isinstance(amount, int) or isinstance(amount, bool)):
        raise ValueError("amount must be integer or null")
    entry_type = payload.get("type")
    if entry_type not in (None, "udhaar", "payment"):
        raise ValueError("type must be udhaar, payment, or null")
    due_date = payload.get("due_date")
    if due_date is not None and not re.match(r"^\d{4}-\d{2}-\d{2}$", str(due_date)):
        raise ValueError("due_date must be YYYY-MM-DD or null")
    missing = payload.get("missing")
    if not isinstance(missing, list):
        raise ValueError("missing must be a list")
    confidence = payload.get("confidence")
    if not isinstance(confidence, (int, float)) or not (0.0 <= float(confidence) <= 1.0):
        raise ValueError("confidence must be float between 0 and 1")
    return payload
