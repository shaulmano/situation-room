"""Write the browser job-check result to company_job_checks.
Run: python sync/jobcheck_write.py <company_key> <company> <result.json>
A missing or broken result file is written as status=error, so the screen never spins forever."""
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gmail_sync import sql, q

key, company, path = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else ""
try:
    r = json.load(open(path, encoding="utf-8"))
except Exception as e:
    r = {"status": "error", "jobs": [], "note": "browser run failed: %s" % str(e)[:120]}
sql("insert into company_job_checks (company_key, company, status, jobs, note, requested_at, checked_at) "
    "values (%s, %s, %s, %s::jsonb, %s, now(), now()) "
    "on conflict (company_key) do update set company = excluded.company, status = excluded.status, "
    "jobs = excluded.jobs, note = excluded.note, checked_at = now()"
    % (q(key), q(company), q(r["status"]), q(json.dumps(r["jobs"], ensure_ascii=False)), q(r.get("note"))))
print("written", key, r["status"], len(r["jobs"]))
