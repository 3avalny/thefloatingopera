"""Audit a trusted local search snapshot. Never publish or export rows."""
import argparse
import datetime
import json
from pathlib import Path
import sqlite3

def audit(path, day):
    src = sqlite3.connect(path.resolve().as_uri() + "?mode=ro", uri=True)
    db = sqlite3.connect(":memory:")
    try:
        src.backup(db)
        if db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]:
            raise ValueError("SQLite integrity check failed")
        if db.execute("UPDATE audit_clock SET as_of=?", (day.isoformat(),)).rowcount != 1:
            raise ValueError("Expected exactly one audit clock")
        db.execute("PRAGMA query_only=ON")
        def ids(view):
            rows = [r[0] for r in db.execute("SELECT id FROM " + view)]
            if None in rows or len(rows) != len(set(rows)):
                raise ValueError("Missing or duplicate IDs in " + view)
            return set(rows)
        all_ids, preview, approved = map(ids, ("opportunities", "search_preview", "public_ready"))
        if not approved <= preview <= all_ids:
            raise ValueError("Unexpected visibility")
        if db.execute("""SELECT 1 FROM public_ready p JOIN opportunities o USING(id)
            WHERE o.publication_approved IS NOT 1 OR o.status IS NOT 'open_verified'
            OR date(o.deadline_date) IS NULL OR date(o.deadline_date)<=?
            OR EXISTS(SELECT 1 FROM review_queue q WHERE q.id=o.id
            AND reason IN ('internal','restricted','possible_duplicate')) LIMIT 1""",
            (day.isoformat(),)).fetchone():
            raise ValueError("Publication gate failed")
        return dict(as_of=day.isoformat(), total=len(all_ids), preview=len(preview),
                    approved=len(approved))
    finally:
        src.close()
        db.close()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--as-of", type=datetime.date.fromisoformat, required=True)
    args = parser.parse_args()
    print(json.dumps(audit(args.snapshot, args.as_of)))
