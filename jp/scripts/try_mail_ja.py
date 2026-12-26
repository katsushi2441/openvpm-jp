#!/usr/bin/env python3
"""日本語版が送るメールを、本物の画面の処理から送らせて受け取り、日本語かどうかを確かめる。外には1通も出ない。
使い方: python3 jp/scripts/try_mail_ja.py <URL> <docker compose の project 名> <受け取り役の番号> <出力フォルダ>
前もって web を CRON_SECRET=test-cron・RESEND_API_KEY=re_test・RESEND_BASE_URL=http://<docker の入口の番地>:<受け取り役の番号> で動かす。
見本のデータ（pnpm db:seed:ja）を入れたテスト用の環境だけで使う（見本の飼い主の宛先は example.com）。"""
import json, re, subprocess, sys, threading, time, uuid, urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

B, PROJECT, PORT, OUT = sys.argv[1].rstrip("/"), sys.argv[2], int(sys.argv[3]), Path(sys.argv[4])
OUT.mkdir(parents=True, exist_ok=True)
mails, ng = [], 0


class H(BaseHTTPRequestHandler):
    def do_POST(self):
        mails.append(json.loads(self.rfile.read(int(self.headers["content-length"]))))
        r = json.dumps({"id": f"test-{len(mails)}"}).encode()
        self.send_response(200)
        self.send_header("content-type", "application/json")
        self.send_header("content-length", str(len(r)))
        self.end_headers()
        self.wfile.write(r)

    def log_message(self, *a):
        pass


threading.Thread(target=ThreadingHTTPServer(("0.0.0.0", PORT), H).serve_forever, daemon=True).start()


def ok(name, cond, extra=""):
    global ng
    ng += not cond
    print(("OK " if cond else "NG ") + name, extra)


def sql(q):
    return subprocess.run(["docker", "exec", "-i", f"{PROJECT}-postgres-1", "sh", "-c", 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA -v ON_ERROR_STOP=1 -f -'],
                          input=q, capture_output=True, text=True, check=True).stdout.strip()


def login(b, mail):
    c = b.new_context(viewport={"width": 1366, "height": 1000}, locale="ja-JP", timezone_id="Asia/Tokyo")
    g = c.new_page()
    g.goto(B + "/login", wait_until="networkidle")
    g.fill("input[type=email]", mail)
    g.fill("input[type=password]", "password123")
    g.locator("button[type=submit]").first.click()
    g.wait_for_url(lambda u: "/login" not in u, timeout=60000)
    return c, g


def m(c, path, data):
    r = c.request.post(f"{B}/api/trpc/{path}", data=json.dumps({"json": data}), headers={"content-type": "application/json", "origin": B})
    return r.status, r.text()


def q(c, path, data):
    r = c.request.get(f"{B}/api/trpc/{path}?input=" + urllib.parse.quote(json.dumps({"json": data})))
    return json.loads(r.text())["result"]["data"]["json"]


def got(name, before, result, must):
    for _ in range(20):
        if len(mails) > before:
            break
        time.sleep(0.25)
    if len(mails) == before:
        return ok(f"{name}: 届いた", False, result[1][:300])
    x = mails[before]
    (OUT / f"{name}.html").write_text(x["html"])
    t = re.sub(r"\s+", " ", re.sub(r"<title>.*?</title>|<!--.*?-->|<[^>]+>", " ", x["html"], flags=re.S))
    eng = [w for w in re.findall(r"[A-Za-z]{3,}", re.sub(r"\S+@\S+", "", x["subject"] + t)) if w not in ("OpenVPM", "FVRCP", "DHPP", "FeLV", "RHDV", "OCD", "Bordetella", "Borrelia", "burgdorferi")]
    ok(f"{name}: 日本語で届いた", all(w in x["subject"] + t for w in must) and 'lang="ja"' in x["html"] and not eng, f"「{x['subject']}」 英字の残り {eng}")


PR = "(select id from practices where name='みほん動物病院')"
with sync_playwright() as p:
    b = p.chromium.launch()
    adm, g = login(b, "admin@neighborhoodvet.example.com")
    sql(f"update users set email_verified_at=now() where practice_id={PR}; update clients set preferred_contact_method='email' where practice_id={PR};")
    row = sql(f"""with a as (select a.id from appointments a join clients c on c.id=a.client_id where a.practice_id={PR} and a.deleted_at is null and c.email is not null order by a.start_time desc limit 1)
      update appointments set status='confirmed', start_time=date_trunc('hour', now())+interval '20 hours', end_time=date_trunc('hour', now())+interval '20 hours 30 minutes' where id=(select id from a) returning id||'|'||patient_id||'|'||client_id;""").splitlines()[0]
    aid, pid, cid = row.split("|")
    n = len(mails)
    r = m(adm, "notifications.sendAppointmentReminder", {"appointmentId": aid})
    got("予約のお知らせ", n, r, ["のご予約のお知らせ", " 様", "日付", "時間"])

    # 診察の締めを待たない請求書（物販など）として送る
    inv = sql(f"update invoices set appointment_id=null where id=(select i.id from invoices i join clients c on c.id=i.client_id where i.practice_id={PR} and i.status::text in ('sent','overdue') and c.email is not null and i.deleted_at is null limit 1) returning id;").splitlines()[0]
    n = len(mails)
    r = m(adm, "notifications.sendInvoiceEmail", {"invoiceId": inv})
    got("請求のお知らせ", n, r, ["ご請求のお知らせ", "お支払い額"])

    n = len(mails)
    r = m(adm, "billing.recordPayment", {"invoiceId": inv, "operationId": str(uuid.uuid4()), "amount": "100", "method": "cash"})
    got("入金のお知らせ", n, r, ["お支払いを受け取りました", "お支払いいただいた額"])

    vac = sql(f"""update vaccination_records set next_due_date=current_date-5 where id=(select v.id from vaccination_records v join patients p on p.id=v.patient_id join clients c on c.id=p.client_id
      where v.practice_id={PR} and v.deleted_at is null and p.deleted_at is null and c.email is not null order by v.administered_at desc limit 1) returning patient_id;""").splitlines()[0]
    # example.com と 555 の番号には自動のお知らせが送られない作りなので、受け取り役にしか届かない番地に替える
    LOCAL = "email='kakunin@clinic.internal', phone='090-1234-5678', preferred_contact_method='email'"
    sql(f"update clients set {LOCAL} where id=(select client_id from patients where id='{vac}');")
    n = len(mails)
    r = m(adm, "notifications.sendVaccinationReminders", {"patientIds": [vac]})
    got("ワクチン接種のお知らせ", n, r, ["ワクチン接種のお知らせ", "接種の予定日"])

    s, t = m(adm, "careReminders.create", {"patientId": pid, "title": "歯石の再診", "dueDate": "2027-01-20"})
    rid = sql(f"select id from care_reminders where practice_id={PR} and title='歯石の再診' order by created_at desc limit 1;")
    g.goto(f"{B}/care-reminders", wait_until="networkidle")
    g.wait_for_timeout(1500)
    n = len(mails)
    r = m(adm, "careReminders.sendOutreach", {"reminderId": rid, "channel": "email", "requestId": str(uuid.uuid4())})
    got("病院からのお知らせ", n, r, ["についてのお知らせ", "歯石の再診", "2027年1月20日"])

    sql(f"update clients set {LOCAL} where id='{cid}'; update appointments set start_time=start_time+interval '1 hour', end_time=end_time+interval '1 hour' where id='{aid}'; update practices set appointment_reminders_enabled=true where id={PR};")
    n = len(mails)
    x = adm.request.get(f"{B}/api/cron/reminders", headers={"authorization": "Bearer test-cron"})
    got("予約のお知らせ（自動）", n, (x.status, x.text()), ["のご予約のお知らせ", " 様"])

    n = len(mails)
    r = m(adm, "settings.inviteStaff", {"email": f"new-{uuid.uuid4().hex[:6]}@example.com", "name": "新人 花子", "role": "front_desk"})
    got("スタッフの招待", n, r, ["への招待", "招待を受ける"])

    n = len(mails)
    r = m(b.new_context(), "auth.requestPasswordReset", {"email": "admin@neighborhoodvet.example.com"})
    got("パスワードの再設定", n, r, ["パスワードの再設定"])

    logs = sql(f"select coalesce(subject,'')||'｜'||replace(content,chr(10),' ') from communications where practice_id={PR} and direction='outbound' and created_at>now()-interval '3 minutes' and coalesce(provider_message_id,'') like 'test-%';")
    ok("送信の履歴も日本語", len(logs.splitlines()) >= 5 and not re.search(r"[A-Za-z]{5,}", re.sub("OpenVPM|FVRCP|Bordetella|Borrelia|burgdorferi", "", logs)), "\n     " + logs.replace("\n", "\n     "))
    g.goto(f"{B}/inbox", wait_until="networkidle")
    g.wait_for_timeout(1500)
    g.screenshot(path=str(OUT / "inbox.png"))
    b.close()
print("NG", ng, "件・受け取ったメール", len(mails), "通")
sys.exit(1 if ng else 0)
