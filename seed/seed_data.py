"""Seed script for Bolo-Bill SQLite database with relative dates in IST."""
import json
import os
import sqlite3
from backend.core import add_days_iso, get_today_ist


def seed_database(db_path: str = "./bolobill.db") -> None:
    conn = sqlite3.connect(db_path)
    cur = conn.cursor()
    cur.executescript(
        """
        PRAGMA foreign_keys = ON;
        CREATE TABLE IF NOT EXISTS customers (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          aliases TEXT NOT NULL DEFAULT '[]',
          language TEXT NOT NULL DEFAULT 'hi',
          phone TEXT,
          created_at TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS entries (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          customer_id INTEGER NOT NULL REFERENCES customers(id),
          amount INTEGER NOT NULL CHECK(amount > 0),
          type TEXT NOT NULL CHECK(type IN ('udhaar','payment')),
          due_date TEXT NULL,
          item TEXT NULL,
          created_at TEXT NOT NULL,
          confirmed INTEGER NOT NULL DEFAULT 0,
          voided INTEGER NOT NULL DEFAULT 0,
          client_id TEXT UNIQUE NOT NULL
        );
        """
    )

    count = cur.execute("SELECT COUNT(*) FROM customers").fetchone()[0]
    if count > 0:
        conn.close()
        return

    today = get_today_ist()
    customers = [
        ("Suresh Patil", json.dumps(["Suresh Patil", "Patil"]), "kn", "+91 90000 00001", today),
        ("Sureshbhai Shah", json.dumps(["Sureshbhai", "Shah"]), "hi", "+91 90000 00002", today),
        ("Lakshmi Naik", json.dumps(["Lakshmi", "Laxmi"]), "kn", "+91 90000 00003", today),
        ("Priya Iyer", json.dumps(["Priya"]), "ta", "+91 90000 00004", today),
        ("Anil Deshmukh", json.dumps(["Anil", "Deshmukh"]), "mr", "+91 90000 00005", today),
    ]
    cur.executemany(
        "INSERT INTO customers (name, aliases, language, phone, created_at) VALUES (?, ?, ?, ?, ?)",
        customers,
    )

    entries = [
        (1, 500, "udhaar", add_days_iso(today, -3), "Atta & oil", f"{add_days_iso(today, -6)}T09:15:00+05:30", 1, 0, "seed-suresh-patil-1"),
        (3, 1200, "udhaar", add_days_iso(today, -8), "Monthly ration", f"{add_days_iso(today, -12)}T11:30:00+05:30", 1, 0, "seed-lakshmi-naik-1"),
        (5, 350, "udhaar", add_days_iso(today, -1), "Dal & sugar", f"{add_days_iso(today, -4)}T17:45:00+05:30", 1, 0, "seed-anil-deshmukh-1"),
        (4, 800, "udhaar", add_days_iso(today, 4), "Rice 10kg", f"{add_days_iso(today, -1)}T10:20:00+05:30", 1, 0, "seed-priya-iyer-1"),
        (2, 250, "udhaar", add_days_iso(today, 3), "Tea & biscuits", f"{today}T08:10:00+05:30", 1, 0, "seed-sureshbhai-shah-1"),
        (3, 200, "payment", None, None, f"{add_days_iso(today, -2)}T18:05:00+05:30", 1, 0, "seed-lakshmi-naik-pay-1"),
    ]
    cur.executemany(
        """INSERT INTO entries (customer_id, amount, type, due_date, item, created_at, confirmed, voided, client_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        entries,
    )
    conn.commit()
    conn.close()


if __name__ == "__main__":
    seed_database(os.getenv("DB_PATH", "./bolobill.db"))
    print("Seeded Bolo-Bill SQLite database.")
