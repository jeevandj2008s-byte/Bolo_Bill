"""Unit tests for Bolo-Bill extraction, date resolution, FIFO balance/overdue math, name matching, and schema validation."""
import unittest
from backend.core import (
    add_days_iso,
    compute_customer_balance_fifo,
    extract_amount,
    match_customer_name,
    resolve_relative_date,
    validate_extracted_schema,
)


class TestBoloBillCore(unittest.TestCase):
    def test_number_parsing_multilingual(self):
        self.assertEqual(extract_amount("Suresh ne do sau udhaar liya"), 200)
        self.assertEqual(extract_amount("Anil ne paanch sau de diye"), 500)
        self.assertEqual(extract_amount("five hundred rupees"), 500)
        self.assertEqual(extract_amount("500 rupaye"), 500)
        self.assertEqual(extract_amount("pachaas"), 50)
        self.assertEqual(extract_amount("ek hazaar"), 1000)
        self.assertEqual(extract_amount("ainuru rupayi"), 500)
        self.assertEqual(extract_amount("aivattu rupaye"), 50)
        self.assertEqual(extract_amount("aimbadhu"), 50)
        self.assertEqual(extract_amount("nooru rupaya"), 100)
        self.assertEqual(extract_amount("dhedh sau"), 150)
        self.assertEqual(extract_amount("dhai sau"), 250)
        self.assertEqual(extract_amount("saade teen sau"), 350)

    def test_date_resolution_ist(self):
        today = "2026-11-30"  # Monday
        self.assertEqual(resolve_relative_date("kal dega", "add_entry", today), "2026-12-01")
        self.assertEqual(resolve_relative_date("kal diya", "record_payment", today), "2026-11-29")
        self.assertEqual(resolve_relative_date("parso", "add_entry", today), "2026-12-02")
        self.assertEqual(resolve_relative_date("Saturday tak", "add_entry", today), "2026-12-05")
        self.assertEqual(resolve_relative_date("Friday-ku tharuvaanga", "add_entry", today), "2026-12-04")
        self.assertEqual(resolve_relative_date("agle hafte", "add_entry", today), "2026-12-07")
        self.assertEqual(resolve_relative_date("mahine ke end tak", "add_entry", today), "2026-11-30")
        self.assertIsNone(resolve_relative_date("Suresh ne 500 liya", "add_entry", today))

    def test_balance_and_overdue_fifo_math(self):
        today = "2026-11-30"
        entries = [
            {"id": 1, "amount": 1200, "type": "udhaar", "due_date": add_days_iso(today, -8), "created_at": "2026-11-20", "confirmed": 1, "voided": 0},
            {"id": 2, "amount": 200, "type": "payment", "due_date": None, "created_at": "2026-11-25", "confirmed": 1, "voided": 0},
            {"id": 3, "amount": 500, "type": "udhaar", "due_date": add_days_iso(today, 3), "created_at": "2026-11-28", "confirmed": 1, "voided": 0},
            {"id": 4, "amount": 800, "type": "udhaar", "due_date": add_days_iso(today, -1), "created_at": "2026-11-29", "confirmed": 0, "voided": 0},
            {"id": 5, "amount": 900, "type": "udhaar", "due_date": add_days_iso(today, -1), "created_at": "2026-11-29", "confirmed": 1, "voided": 1},
        ]
        res = compute_customer_balance_fifo(entries, today)
        self.assertEqual(res["balance"], 1500)
        self.assertEqual(res["overdue_amount"], 1000)
        self.assertTrue(res["is_overdue"])
        self.assertEqual(res["days_late"], 8)

    def test_name_matching_disambiguation(self):
        customers = [
            {"id": 1, "name": "Suresh Patil", "aliases": ["Patil"], "language": "kn"},
            {"id": 2, "name": "Sureshbhai Shah", "aliases": ["Sureshbhai"], "language": "hi"},
            {"id": 3, "name": "Lakshmi Naik", "aliases": ["Laxmi"], "language": "kn"},
        ]
        ambig = match_customer_name("Suresh", customers)
        self.assertEqual(ambig["status"], "ambiguous")
        resolved = match_customer_name("Laxmi", customers)
        self.assertEqual(resolved["status"], "resolved")
        self.assertEqual(resolved["customer"]["id"], 3)
        new_c = match_customer_name("Mahesh", customers)
        self.assertEqual(new_c["status"], "new_customer")

    def test_schema_rejection(self):
        valid = {
            "intent": "add_entry",
            "customer_name": "Suresh",
            "amount": 500,
            "type": "udhaar",
            "due_date": "2026-12-05",
            "item": None,
            "corrected_field": None,
            "missing": [],
            "language": "hi",
            "confidence": 0.94,
        }
        self.assertEqual(validate_extracted_schema(valid)["amount"], 500)

        with self.assertRaises(ValueError):
            validate_extracted_schema({**valid, "intent": "hack_db"})
        with self.assertRaises(ValueError):
            validate_extracted_schema({**valid, "amount": "five hundred"})
        with self.assertRaises(ValueError):
            validate_extracted_schema({**valid, "due_date": "Saturday"})


if __name__ == "__main__":
    unittest.main()
