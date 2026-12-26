import { mt, petInMessage } from "@/lib/client-message";
import { sendSms, type SmsDispatchResult } from "@/lib/sms-dispatch";

export {
  prepareCampaignSmsBody,
  reconcileSmsSendAttempt,
  resendSmsAttempt,
  sendSms,
  SMS_COMPLIANCE_FOOTER,
  SMS_MAX_BODY_LENGTH,
} from "@/lib/sms-dispatch";
export type {
  SmsDispatchOutcome,
  SmsDispatchResult,
  SmsSendOptions,
} from "@/lib/sms-dispatch";

// ---------------------------------------------------------------------------
// Core send function
//
// Transport is provider-agnostic (lib/messaging): explicit locations bind the
// persisted provider and sender from one active location_messaging row. Calls
// without a location retain the env-selected provider/sender fallback for dev.
// This module keeps the hosted entitlement gate and usage metering.
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Appointment reminder SMS
// ---------------------------------------------------------------------------

export async function sendAppointmentReminderSms(data: {
  to: string;
  patientName: string;
  appointmentDate: string;
  appointmentTime: string;
  practiceName: string;
  practicePhone?: string;
  practiceId: string;
  locationId?: string;
  clientId?: string;
  communicationId?: string;
  source?: string;
  sourceId?: string;
  idempotencyKey?: string;
}): Promise<SmsDispatchResult> {
  const vars = {
    patient: petInMessage(data.patientName),
    date: data.appointmentDate,
    time: data.appointmentTime,
  };
  const body = data.practicePhone
    ? mt(
        "Reminder: {patient} has an appointment on {date} at {time}. Call {phone} to reschedule.",
        { ...vars, phone: data.practicePhone },
      )
    : mt(
        "Reminder: {patient} has an appointment on {date} at {time}. Contact us to reschedule.",
        vars,
      );

  const result = await sendSms({
    to: data.to,
    body,
    practiceId: data.practiceId,
    locationId: data.locationId,
    clientId: data.clientId,
    communicationId: data.communicationId,
    source: data.source ?? "appointment_reminder",
    sourceId: data.sourceId,
    idempotencyKey: data.idempotencyKey,
  });
  return result;
}

// ---------------------------------------------------------------------------
// Vaccination reminder SMS
// ---------------------------------------------------------------------------

export async function sendVaccinationReminderSms(data: {
  to: string;
  patientName: string;
  vaccineName: string;
  practiceName: string;
  practicePhone?: string;
  practiceId: string;
  locationId?: string;
  clientId?: string;
  communicationId?: string;
  sourceId?: string;
  idempotencyKey?: string;
}): Promise<SmsDispatchResult> {
  const vars = {
    patient: petInMessage(data.patientName),
    vaccine: data.vaccineName,
  };
  const body = data.practicePhone
    ? mt(
        "{patient} is due for their {vaccine} vaccination. Call {phone} to schedule.",
        { ...vars, phone: data.practicePhone },
      )
    : mt(
        "{patient} is due for their {vaccine} vaccination. Contact us to schedule.",
        vars,
      );

  const result = await sendSms({
    to: data.to,
    body,
    practiceId: data.practiceId,
    locationId: data.locationId,
    clientId: data.clientId,
    communicationId: data.communicationId,
    source: "vaccination_recall",
    sourceId: data.sourceId,
    idempotencyKey: data.idempotencyKey,
  });
  return result;
}

// ---------------------------------------------------------------------------
// Care reminder SMS
// ---------------------------------------------------------------------------

export async function sendCareReminderSms(data: {
  to: string;
  patientName: string;
  reminderTitle: string;
  dueDate: string;
  practiceName: string;
  practicePhone?: string;
  practiceId: string;
  locationId: string;
  clientId: string;
  communicationId: string;
  sourceId: string;
  idempotencyKey: string;
}): Promise<SmsDispatchResult> {
  const vars = {
    patient: petInMessage(data.patientName),
    title: data.reminderTitle,
    date: data.dueDate,
  };
  return sendSms({
    to: data.to,
    body: data.practicePhone
      ? mt(
          "Reminder for {patient}: {title}. Reminder date: {date}. Call {phone} with questions.",
          { ...vars, phone: data.practicePhone },
        )
      : mt(
          "Reminder for {patient}: {title}. Reminder date: {date}. Contact us with questions.",
          vars,
        ),
    practiceId: data.practiceId,
    locationId: data.locationId,
    clientId: data.clientId,
    communicationId: data.communicationId,
    source: "care_reminder",
    sourceId: data.sourceId,
    idempotencyKey: data.idempotencyKey,
  });
}
