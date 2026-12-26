import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it, vi } from "vitest";
import catalog from "@/lib/i18n/messages/client-messages-ja.json";

/**
 * Every email and SMS of the Japanese build. Set MAIL_JA_OUT=<dir> to keep the
 * rendered emails and look at them.
 */
const OUT = process.env.MAIL_JA_OUT;
const mocks = vi.hoisted(() => ({
  send: vi.fn(async () => ({ data: { id: "mail_1" }, error: null })),
  sendSms: vi.fn(async () => ({ success: true })),
}));
vi.mock("resend", () => ({
  Resend: vi.fn(() => ({ emails: { send: mocks.send } })),
}));
vi.mock("@/lib/sms-dispatch", () => ({ sendSms: mocks.sendSms }));

let email: typeof import("@/lib/email");
let sms: typeof import("@/lib/sms");
let message: typeof import("@/lib/client-message");

const clinic = { practiceName: "みほん動物病院", practicePhone: "052-000-0000" };
const owner = {
  to: "owner@example.jp",
  clientName: "佐藤 花子",
  patientName: "ポチ",
};

function lastMail(name: string): { subject: string; text: string } {
  const call = mocks.send.mock.lastCall as unknown as [
    { subject: string; html: string },
  ];
  const { subject, html } = call[0];
  if (OUT) {
    mkdirSync(OUT, { recursive: true });
    writeFileSync(join(OUT, `${name}.html`), html);
    writeFileSync(join(OUT, `${name}.txt`), subject);
  }
  expect(html).toContain('<html lang="ja">');
  const text = html
    .replace(/<style[\s\S]*?<\/style>|<!--[\s\S]*?-->|<[^>]+>/g, " ")
    .replace(/\s+/g, " ");
  expectNoEnglish(subject + text);
  return { subject, text };
}

function expectNoEnglish(text: string) {
  const words = (text.match(/[A-Za-z]{2,}/g) ?? []).filter(
    (word) => !/^(OpenVPM|STOP|HELP|SMS)$/.test(word),
  );
  expect(words).toEqual([]);
  expect(text).not.toMatch(/[{}]|undefined|null/);
}

describe("messages of the Japanese build", () => {
  beforeAll(async () => {
    vi.resetModules();
    vi.stubEnv("NEXT_PUBLIC_OPENVPM_LANGUAGE", "ja");
    vi.stubEnv("NEXT_PUBLIC_DEMO_MODE", "");
    vi.stubEnv("RESEND_API_KEY", "re_test");
    email = await import("@/lib/email");
    sms = await import("@/lib/sms");
    message = await import("@/lib/client-message");
  });

  it("has a translation for every message in the source", () => {
    const files = [
      "lib/email.ts",
      "lib/sms.ts",
      "lib/sms-dispatch.ts",
      "lib/client-message.ts",
      "lib/messaging/appointment-reminder.ts",
      "server/vaccination-recalls.ts",
      "server/routers/notifications.ts",
      "server/routers/communications.ts",
      "app/api/cron/reminders/route.ts",
    ];
    const keys = Object.keys(catalog).map((key) => key.split("|")[0]!);
    const missing = files.flatMap((file) => {
      const source = readFileSync(file, "utf8");
      const found = [
        ...source.matchAll(/\bmt\(\s*("(?:[^"\\]|\\.)*")/g),
        ...source.matchAll(/[?:]\s*("(?:[^"\\]|\\.)*\{patient\}(?:[^"\\]|\\.)*")/g),
      ].map((match) => JSON.parse(match[1]!) as string);
      return found.filter((key) => !keys.includes(key));
    });
    expect(missing).toEqual([]);
  });

  it("keeps the placeholders of every message", () => {
    for (const [key, value] of Object.entries(catalog)) {
      const known = new Set([...(key.match(/\{\w+\}/g) ?? []), "{practice}"]);
      for (const name of value.match(/\{\w+\}/g) ?? [])
        expect(known, key).toContain(name);
    }
  });

  it("appointment, vaccination and care reminders", async () => {
    const date = new Date("2026-12-28T01:30:00Z");
    const appointment = {
      ...owner,
      ...clinic,
      appointmentDate: message.visitDate(date, "Asia/Tokyo"),
      appointmentTime: message.visitTime(date, "Asia/Tokyo"),
    };
    await email.sendAppointmentReminder(appointment);
    const visit = lastMail("appointment");
    expect(visit.subject).toBe(
      "【みほん動物病院】ポチちゃんのご予約のお知らせ（2026年12月28日(月)）",
    );
    expect(visit.text).toContain("佐藤 花子 様");
    expect(visit.text).toContain("10:30");
    await email.sendAppointmentReminder({
      ...appointment,
      practicePhone: undefined,
    });
    expect(lastMail("appointment-no-phone").text).toContain("病院までお電話");

    await email.sendVaccinationReminder({
      ...owner,
      ...clinic,
      vaccineName: "狂犬病、混合ワクチン",
      dueDate: "2027年1月10日",
    });
    expect(lastMail("vaccination").text).toContain("接種の予定日");
    await email.sendCareReminder({
      ...owner,
      ...clinic,
      reminderTitle: "歯石の再診",
      dueDate: "2027年1月10日",
      idempotencyKey: "k",
    });
    const care = lastMail("care");
    expect(care.subject).toBe(
      message.careReminderMessage({
        clientName: owner.clientName,
        patientName: owner.patientName,
        title: "歯石の再診",
        dueDate: "2027年1月10日",
      }).subject,
    );
  });

  it("invoice and payment", async () => {
    for (const patientName of ["ポチ", undefined]) {
      await email.sendInvoiceEmail({
        ...owner,
        ...clinic,
        patientName,
        invoiceTotal: "￥12,100",
        dueDate: "2027年1月10日",
        portalUrl: "https://example.jp/portal",
      });
      const invoice = lastMail(patientName ? "invoice" : "invoice-no-pet");
      expect(invoice.text).toContain("お支払い期限");
      for (const fullyPaid of [true, false]) {
        await email.sendClientPaymentReceiptEmail({
          ...owner,
          ...clinic,
          patientName,
          amountPaid: "￥5,000",
          balanceRemaining: "￥7,100",
          fullyPaid,
        });
        const text = lastMail(`receipt-${patientName ?? "none"}-${fullyPaid}`).text;
        expect(text.includes("残りのお支払い額")).toBe(!fullyPaid);
      }
    }
  });

  it("staff account emails", async () => {
    await email.sendStaffInviteEmail({
      to: "staff@example.jp",
      inviterName: "鈴木 一郎",
      practiceName: clinic.practiceName,
      inviteUrl: "https://example.jp/i",
    });
    lastMail("invite");
    const account = { to: "staff@example.jp", name: "鈴木 一郎" };
    await email.sendPasswordResetEmail({
      ...account,
      resetUrl: "https://example.jp/r",
    });
    lastMail("reset");
    await email.sendVerificationEmail({
      ...account,
      verifyUrl: "https://example.jp/v",
    });
    lastMail("verify");
  });

  it("SMS with and without a clinic phone number", async () => {
    const actual =
      await vi.importActual<typeof import("@/lib/sms-dispatch")>(
        "@/lib/sms-dispatch",
      );
    const ids = {
      practiceId: "p",
      locationId: "l",
      clientId: "c",
      communicationId: "m",
      sourceId: "s",
      idempotencyKey: "k",
    };
    for (const practicePhone of ["052-000-0000", undefined]) {
      const base = { ...ids, ...clinic, practicePhone, to: "x", patientName: "ポチ" };
      await sms.sendAppointmentReminderSms({
        ...base,
        appointmentDate: "2026年12月28日(月)",
        appointmentTime: "10:30",
      });
      await sms.sendVaccinationReminderSms({ ...base, vaccineName: "狂犬病" });
      await sms.sendCareReminderSms({
        ...base,
        reminderTitle: "歯石の再診",
        dueDate: "2027年1月10日",
      });
    }
    const bodies = mocks.sendSms.mock.calls.map(
      (call) => (call as unknown as [{ body: string }])[0].body,
    );
    expect(bodies).toHaveLength(6);
    for (const content of bodies) {
      const final = actual.prepareCampaignSmsBody({
        registeredDisplayName: clinic.practiceName,
        content,
      });
      expect(final.success).toBe(true);
      if (final.success) {
        expectNoEnglish(final.body);
        expect(final.body).toContain("STOP");
        if (OUT) console.log(final.body.length, final.body);
      }
    }
    // Staff must not type a second opt-out line by hand.
    expect(
      actual.prepareCampaignSmsBody({
        registeredDisplayName: clinic.practiceName,
        content: "お薬ができました。停止は STOP と返信してください。",
      }).success,
    ).toBe(false);
  });

  it("names the pet naturally", () => {
    expect(message.petInMessage("ポチ")).toBe("ポチちゃん");
    expect(message.petInMessage("ハナちゃん")).toBe("ハナちゃん");
    expect(message.petInMessage("Unknown")).toBe("ペット");
  });
});
