-- Japanese consent PDFs (embedded Japanese typeface, Japanese labels) are a new
-- renderer generation. v1 and v2 keep reproducing their exact historical bytes.
ALTER TABLE "consent_requests" DROP CONSTRAINT "consent_requests_document_render_version_check";--> statement-breakpoint
ALTER TABLE "consent_requests" ADD CONSTRAINT "consent_requests_document_render_version_check" CHECK ("consent_requests"."document_render_version" is null or "consent_requests"."document_render_version" in ('consent-pdf-v1', 'consent-pdf-v2', 'consent-pdf-v3-ja'));--> statement-breakpoint
-- Same body as 0102; new signing claims may also use consent-pdf-v3-ja.
CREATE OR REPLACE FUNCTION public.protect_consent_request_evidence()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $fn$
DECLARE
  changed_steps integer := 0;
  owner_name text;
BEGIN
  SELECT pg_catalog.pg_get_userbyid(class.relowner)
  INTO owner_name
  FROM pg_catalog.pg_class AS class
  WHERE class.oid = 'public.consent_requests'::pg_catalog.regclass;

  -- A database owner can already disable triggers. Keep owner-only migrations
  -- and deterministic fixtures possible without creating an application-role
  -- escape hatch. app.rls_bypass is deliberately ignored here.
  IF current_user = owner_name THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'pending'
       OR NEW.deleted_at IS NOT NULL
       OR NEW.signer_name IS NOT NULL
       OR NEW.signed_at IS NOT NULL
       OR NEW.signature_png_bytes IS NOT NULL
       OR NEW.signature_sha256 IS NOT NULL
       OR NEW.signature_method IS NOT NULL
       OR NEW.signer_attestation_version IS NOT NULL
       OR NEW.document_render_version IS NOT NULL
       OR NEW.file_id IS NOT NULL
       OR NEW.storage_lease_token IS NOT NULL
       OR NEW.storage_lease_expires_at IS NOT NULL
       OR NEW.signed_file_key IS NOT NULL
       OR NEW.signed_file_checksum_sha256 IS NOT NULL
       OR NEW.signed_file_size_bytes IS NOT NULL
       OR NEW.signed_file_object_etag IS NOT NULL
       OR NEW.signed_file_object_version_id IS NOT NULL
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Consent requests must begin pending without signer evidence';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'Consent requests cannot be deleted';
  END IF;

  IF ROW(NEW.id, NEW.created_at, NEW.practice_id, NEW.patient_id,
         NEW.created_by, NEW.appointment_id, NEW.form_id, NEW.token,
         NEW.token_hash, NEW.expires_at, NEW.title, NEW.body_text)
     IS DISTINCT FROM
     ROW(OLD.id, OLD.created_at, OLD.practice_id, OLD.patient_id,
         OLD.created_by, OLD.appointment_id, OLD.form_id, OLD.token,
         OLD.token_hash, OLD.expires_at, OLD.title, OLD.body_text)
  THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Consent request identity and content are immutable';
  END IF;
  IF NEW.deleted_at IS DISTINCT FROM OLD.deleted_at THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Consent requests cannot be soft-deleted';
  END IF;

  IF OLD.status = 'signed' THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Signed consent evidence is terminal';
  END IF;

  IF OLD.status = 'pending' AND NEW.status = 'pending' THEN
    IF ROW(NEW.signer_name, NEW.signed_at, NEW.signature_png_bytes,
           NEW.signature_sha256, NEW.signature_method,
           NEW.signer_attestation_version, NEW.document_render_version,
           NEW.file_id, NEW.storage_lease_token,
           NEW.storage_lease_expires_at, NEW.signed_file_key,
           NEW.signed_file_checksum_sha256, NEW.signed_file_size_bytes,
           NEW.signed_file_object_etag, NEW.signed_file_object_version_id)
       IS DISTINCT FROM
       ROW(OLD.signer_name, OLD.signed_at, OLD.signature_png_bytes,
           OLD.signature_sha256, OLD.signature_method,
           OLD.signer_attestation_version, OLD.document_render_version,
           OLD.file_id, OLD.storage_lease_token,
           OLD.storage_lease_expires_at, OLD.signed_file_key,
           OLD.signed_file_checksum_sha256, OLD.signed_file_size_bytes,
           OLD.signed_file_object_etag, OLD.signed_file_object_version_id)
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Pending consent evidence cannot be edited';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'pending' AND NEW.status = 'signing' THEN
    IF NEW.signer_name IS NULL
       OR pg_catalog.length(pg_catalog.btrim(NEW.signer_name)) NOT BETWEEN 1 AND 120
       OR NEW.signed_at IS NULL
       OR NEW.signature_png_bytes IS NULL
       OR NEW.signature_sha256 IS NULL
       OR NEW.signature_method NOT IN ('drawn', 'typed')
       OR NEW.signer_attestation_version <> 'owner-authority-v1'
       OR NEW.document_render_version NOT IN ('consent-pdf-v2', 'consent-pdf-v3-ja')
       OR NEW.file_id IS NOT NULL
       OR NEW.storage_lease_token IS NOT NULL
       OR NEW.storage_lease_expires_at IS NOT NULL
       OR NEW.signed_file_key IS NOT NULL
       OR NEW.signed_file_checksum_sha256 IS NOT NULL
       OR NEW.signed_file_size_bytes IS NOT NULL
       OR NEW.signed_file_object_etag IS NOT NULL
       OR NEW.signed_file_object_version_id IS NOT NULL
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Signing claim requires complete immutable evidence';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'signing' AND NEW.status = 'signing' THEN
    IF ROW(NEW.signer_name, NEW.signed_at, NEW.signature_png_bytes,
           NEW.signature_sha256, NEW.signature_method)
       IS DISTINCT FROM
       ROW(OLD.signer_name, OLD.signed_at, OLD.signature_png_bytes,
           OLD.signature_sha256, OLD.signature_method)
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Signer evidence is immutable after signing begins';
    END IF;
    IF ROW(NEW.signed_file_key, NEW.signed_file_checksum_sha256,
           NEW.signed_file_size_bytes, NEW.signed_file_object_etag,
           NEW.signed_file_object_version_id)
       IS DISTINCT FROM
       ROW(OLD.signed_file_key, OLD.signed_file_checksum_sha256,
           OLD.signed_file_size_bytes, OLD.signed_file_object_etag,
           OLD.signed_file_object_version_id)
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Final signed-file evidence is set only at finalization';
    END IF;

    IF NEW.signer_attestation_version IS DISTINCT FROM OLD.signer_attestation_version THEN
      changed_steps := changed_steps + 1;
      IF OLD.signer_attestation_version IS NOT NULL
         OR NEW.signer_attestation_version <> 'owner-authority-v1'
         OR OLD.expires_at <= pg_catalog.clock_timestamp()
      THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
          MESSAGE = 'Legacy signer authority may be acknowledged only once on a live link';
      END IF;
    END IF;

    IF NEW.document_render_version IS DISTINCT FROM OLD.document_render_version THEN
      changed_steps := changed_steps + 1;
      -- Direct application-role renderer recovery is forbidden. The narrowly
      -- scoped resolver below compares both frozen generations to the durable
      -- reservation and performs the one-time CAS as its owner.
      IF OLD.document_render_version IS NOT NULL
         OR NEW.document_render_version NOT IN ('consent-pdf-v1', 'consent-pdf-v2')
         OR current_user = session_user
      THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
          MESSAGE = 'Legacy consent renderer requires deterministic recovery';
      END IF;
    END IF;

    IF NEW.file_id IS DISTINCT FROM OLD.file_id THEN
      changed_steps := changed_steps + 1;
      IF OLD.file_id IS NOT NULL OR NEW.file_id IS NULL OR NOT EXISTS (
        SELECT 1
        FROM public.files AS file
        WHERE file.id = NEW.file_id
          AND file.practice_id = OLD.practice_id
          AND file.idempotency_key = OLD.id
          AND file.category = 'consents'
          AND file.source = 'consent_signature'
          AND file.mime_type = 'application/pdf'
          AND file.patient_id = OLD.patient_id
          AND file.storage_status = 'pending_upload'
          AND file.deleted_at IS NULL
      ) THEN
        RAISE EXCEPTION USING ERRCODE = '23514',
          MESSAGE = 'Consent file binding must target its exact reservation';
      END IF;
    END IF;

    IF ROW(NEW.storage_lease_token, NEW.storage_lease_expires_at)
       IS DISTINCT FROM
       ROW(OLD.storage_lease_token, OLD.storage_lease_expires_at)
    THEN
      changed_steps := changed_steps + 1;
      IF NEW.storage_lease_token IS NULL THEN
        IF OLD.storage_lease_token IS NULL
           OR NEW.storage_lease_expires_at IS NOT NULL
           OR current_user = session_user
        THEN
          RAISE EXCEPTION USING ERRCODE = '23514',
            MESSAGE = 'Consent render lease release requires its exact fenced function';
        END IF;
      ELSE
        IF NEW.storage_lease_expires_at IS NULL
           OR NEW.storage_lease_expires_at <= pg_catalog.clock_timestamp()
           OR NEW.storage_lease_expires_at > pg_catalog.clock_timestamp() + interval '5 minutes'
           OR (OLD.storage_lease_token IS NOT NULL
               AND OLD.storage_lease_expires_at > pg_catalog.clock_timestamp())
        THEN
          RAISE EXCEPTION USING ERRCODE = '23514',
            MESSAGE = 'Consent render lease acquisition requires an absent or stale fence';
        END IF;
      END IF;
    END IF;

    IF changed_steps > 1 THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Consent signing recovery transitions must be isolated';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.status = 'signing' AND NEW.status = 'signed' THEN
    IF ROW(NEW.signer_name, NEW.signed_at, NEW.signature_png_bytes,
           NEW.signature_sha256, NEW.signature_method,
           NEW.signer_attestation_version, NEW.document_render_version,
           NEW.file_id)
       IS DISTINCT FROM
       ROW(OLD.signer_name, OLD.signed_at, OLD.signature_png_bytes,
           OLD.signature_sha256, OLD.signature_method,
           OLD.signer_attestation_version, OLD.document_render_version,
           OLD.file_id)
       OR OLD.file_id IS NULL
       OR OLD.storage_lease_token IS NULL
       OR NEW.storage_lease_token IS NOT NULL
       OR NEW.storage_lease_expires_at IS NOT NULL
       OR NEW.signature_method NOT IN ('drawn', 'typed')
       OR NEW.signer_attestation_version <> 'owner-authority-v1'
       OR NEW.document_render_version NOT IN ('consent-pdf-v1', 'consent-pdf-v2', 'consent-pdf-v3-ja')
       OR current_user = session_user
       OR NEW.signed_file_key IS NULL
       OR NEW.signed_file_checksum_sha256 !~ '^[0-9a-f]{64}$'
       OR NEW.signed_file_size_bytes IS NULL
       OR NEW.signed_file_size_bytes <= 0
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Consent finalization requires unchanged signer and exact file evidence';
    END IF;
    RETURN NEW;
  END IF;

  RAISE EXCEPTION USING ERRCODE = '23514',
    MESSAGE = 'Invalid consent request state transition';
END
$fn$;--> statement-breakpoint
-- Same body as 0103; backups may also carry consent-pdf-v3-ja evidence.
CREATE OR REPLACE FUNCTION public.restore_signed_consent_evidence(
  p_practice_id uuid,
  p_evidence jsonb
) RETURNS TABLE(result_id uuid, was_inserted boolean)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $fn$
DECLARE
  owner_name text;
  restored_signature_bytes bytea;
  restored_evidence_id uuid;
  restored_patient_id uuid;
  restored_created_by uuid;
  restored_appointment_id uuid;
  restored_form_id uuid;
  restored_file_id uuid;
  restored_created_at timestamptz;
  restored_updated_at timestamptz;
  restored_expires_at timestamptz;
  restored_signed_at timestamptz;
  restored_file_size integer;
  restored_evidence_profile text;
  png_width bigint;
  png_height bigint;
  existing_record public.consent_requests%ROWTYPE;
BEGIN
  SELECT pg_catalog.pg_get_userbyid(class.relowner)
  INTO owner_name
  FROM pg_catalog.pg_class AS class
  WHERE class.oid = 'public.consent_requests'::pg_catalog.regclass;
  IF session_user <> owner_name THEN
    RAISE EXCEPTION USING ERRCODE = '42501',
      MESSAGE = 'Signed consent evidence restore requires the database owner';
  END IF;
  IF pg_catalog.jsonb_typeof(p_evidence) <> 'object' THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Signed consent evidence must be a JSON object';
  END IF;
  IF p_evidence ?| ARRAY[
    'token', 'tokenHash', 'storageLeaseToken', 'storageLeaseExpiresAt',
    'deletedAt', 'receiptCapability', 'signedFileObjectEtag',
    'signedFileObjectVersionId'
  ] THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Signed consent backup contains forbidden capability or provider state';
  END IF;

  BEGIN
    restored_evidence_id := (p_evidence->>'id')::uuid;
    restored_patient_id := (p_evidence->>'patientId')::uuid;
    restored_created_by := NULLIF(p_evidence->>'createdBy', '')::uuid;
    restored_appointment_id := NULLIF(p_evidence->>'appointmentId', '')::uuid;
    restored_form_id := NULLIF(p_evidence->>'formId', '')::uuid;
    restored_file_id := (p_evidence->>'fileId')::uuid;
    restored_created_at := (p_evidence->>'createdAt')::timestamptz;
    restored_updated_at := (p_evidence->>'updatedAt')::timestamptz;
    restored_expires_at := (p_evidence->>'expiresAt')::timestamptz;
    restored_signed_at := (p_evidence->>'signedAt')::timestamptz;
    restored_file_size := (p_evidence->>'signedFileSizeBytes')::integer;
    restored_evidence_profile := p_evidence->>'evidenceProfile';
    IF p_evidence->>'signaturePngBase64' IS NOT NULL THEN
      restored_signature_bytes := pg_catalog.decode(
        p_evidence->>'signaturePngBase64',
        'base64'
      );
    ELSE
      restored_signature_bytes := NULL;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION USING ERRCODE = '22023',
      MESSAGE = 'Signed consent backup has invalid encoded fields';
  END;

  IF p_evidence->>'practiceId' IS DISTINCT FROM p_practice_id::text
     OR p_evidence->>'title' IS NULL
     OR pg_catalog.length(p_evidence->>'title') NOT BETWEEN 1 AND 200
     OR p_evidence->>'bodyText' IS NULL
     OR p_evidence->>'signerName' IS NULL
     OR pg_catalog.length(pg_catalog.btrim(p_evidence->>'signerName')) NOT BETWEEN 1 AND 120
     OR p_evidence->>'signedFileKey' IS NULL
     OR p_evidence->>'signedFileKey' NOT LIKE p_practice_id::text || '/%'
     OR p_evidence->>'signedFileChecksumSha256' !~ '^[0-9a-f]{64}$'
     OR restored_file_size <= 0
     OR restored_created_at IS NULL OR restored_updated_at IS NULL
     OR restored_expires_at IS NULL OR restored_signed_at IS NULL
  THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Signed consent backup failed terminal evidence validation';
  END IF;

  IF restored_evidence_profile = 'attested-signature-v1' THEN
    IF restored_signature_bytes IS NULL
       OR p_evidence->>'signatureSha256' IS NULL
       OR p_evidence->>'signatureSha256' !~ '^[0-9a-f]{64}$'
       OR p_evidence->>'signatureSha256' <> pg_catalog.encode(pg_catalog.sha256(restored_signature_bytes), 'hex')
       OR p_evidence->>'signatureMethod' IS NULL
       OR p_evidence->>'signatureMethod' NOT IN ('drawn', 'typed')
       OR p_evidence->>'signerAttestationVersion' IS DISTINCT FROM 'owner-authority-v1'
       OR p_evidence->>'documentRenderVersion' IS NULL
       OR p_evidence->>'documentRenderVersion' NOT IN ('consent-pdf-v1', 'consent-pdf-v2', 'consent-pdf-v3-ja')
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Attested signed consent backup has invalid provenance';
    END IF;
  ELSIF restored_evidence_profile = 'legacy-pre-attestation-v1' THEN
    IF p_evidence->'signatureMethod' IS DISTINCT FROM 'null'::jsonb
       OR p_evidence->'signerAttestationVersion' IS DISTINCT FROM 'null'::jsonb
       OR p_evidence->'documentRenderVersion' IS DISTINCT FROM 'null'::jsonb
       OR (
         restored_signature_bytes IS NULL
         AND (
           p_evidence->'signaturePngBase64' IS DISTINCT FROM 'null'::jsonb
           OR p_evidence->'signatureSha256' IS DISTINCT FROM 'null'::jsonb
         )
       )
       OR (
         restored_signature_bytes IS NOT NULL
         AND (
           p_evidence->>'signatureSha256' IS NULL
           OR p_evidence->>'signatureSha256' !~ '^[0-9a-f]{64}$'
           OR p_evidence->>'signatureSha256' <> pg_catalog.encode(pg_catalog.sha256(restored_signature_bytes), 'hex')
         )
       )
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Legacy signed consent backup has invalid evidence provenance';
    END IF;
  ELSE
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Signed consent backup evidence profile is unsupported';
  END IF;

  IF restored_signature_bytes IS NOT NULL THEN
    IF pg_catalog.octet_length(restored_signature_bytes) NOT BETWEEN 24 AND 500000
       OR pg_catalog.substring(restored_signature_bytes, 1, 8) <> pg_catalog.decode('89504e470d0a1a0a', 'hex')
       OR pg_catalog.substring(restored_signature_bytes, 13, 4) <> pg_catalog.convert_to('IHDR', 'UTF8')
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Signed consent backup PNG bytes are invalid';
    END IF;

    png_width :=
      pg_catalog.get_byte(restored_signature_bytes, 16) * 16777216::bigint +
      pg_catalog.get_byte(restored_signature_bytes, 17) * 65536::bigint +
      pg_catalog.get_byte(restored_signature_bytes, 18) * 256::bigint +
      pg_catalog.get_byte(restored_signature_bytes, 19);
    png_height :=
      pg_catalog.get_byte(restored_signature_bytes, 20) * 16777216::bigint +
      pg_catalog.get_byte(restored_signature_bytes, 21) * 65536::bigint +
      pg_catalog.get_byte(restored_signature_bytes, 22) * 256::bigint +
      pg_catalog.get_byte(restored_signature_bytes, 23);
    IF png_width NOT BETWEEN 1 AND 2048
       OR png_height NOT BETWEEN 1 AND 2048
       OR png_width * png_height > 2000000
    THEN
      RAISE EXCEPTION USING ERRCODE = '23514',
        MESSAGE = 'Signed consent backup PNG dimensions are invalid';
    END IF;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.practices AS practice
    WHERE practice.id = p_practice_id
      AND practice.recovery_hold = true
      AND practice.deleted_at IS NULL
  ) OR NOT EXISTS (
    SELECT 1 FROM public.patients AS patient
    WHERE patient.id = restored_patient_id AND patient.practice_id = p_practice_id
  ) OR (restored_created_by IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.users AS staff
    WHERE staff.id = restored_created_by AND staff.practice_id = p_practice_id
  )) OR (restored_appointment_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.appointments AS appointment
    WHERE appointment.id = restored_appointment_id
      AND appointment.practice_id = p_practice_id
      AND appointment.patient_id = restored_patient_id
  )) OR (restored_form_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.consent_forms AS form
    WHERE form.id = restored_form_id AND form.practice_id = p_practice_id
  )) OR NOT EXISTS (
    SELECT 1 FROM public.files AS file
    WHERE file.id = restored_file_id
      AND file.practice_id = p_practice_id
      AND file.uploaded_by IN (
        SELECT staff.id FROM public.users AS staff
        WHERE staff.practice_id = p_practice_id
      )
      AND file.file_key = p_evidence->>'signedFileKey'
      AND file.checksum_sha256 = p_evidence->>'signedFileChecksumSha256'
      AND file.file_size_bytes = restored_file_size
      AND file.mime_type = 'application/pdf'
      AND file.category = 'consents'
      AND file.source = 'consent_signature'
      AND file.idempotency_key = restored_evidence_id
      AND file.entity_type = 'patient'
      AND file.entity_id = restored_patient_id
      AND file.patient_id = restored_patient_id
      AND file.appointment_id IS NOT DISTINCT FROM restored_appointment_id
      AND file.storage_status IN ('unverified', 'available')
      AND file.deleted_at IS NULL
  ) THEN
    RAISE EXCEPTION USING ERRCODE = '23514',
      MESSAGE = 'Signed consent backup parents or exact PDF manifest are unavailable';
  END IF;

  SELECT consent.*
  INTO existing_record
  FROM public.consent_requests AS consent
  WHERE consent.id = restored_evidence_id;
  IF FOUND THEN
    IF ROW(existing_record.created_at, existing_record.updated_at,
           existing_record.practice_id, existing_record.patient_id,
           existing_record.created_by, existing_record.appointment_id,
           existing_record.form_id, existing_record.expires_at,
           existing_record.title, existing_record.body_text,
           existing_record.status, existing_record.signer_name,
           existing_record.signed_at, existing_record.signature_png_bytes,
           existing_record.signature_sha256, existing_record.signature_method,
           existing_record.signer_attestation_version,
           existing_record.document_render_version, existing_record.file_id,
           existing_record.signed_file_key,
           existing_record.signed_file_checksum_sha256,
           existing_record.signed_file_size_bytes,
           existing_record.signed_file_object_etag,
           existing_record.signed_file_object_version_id,
           existing_record.token, existing_record.token_hash,
           existing_record.storage_lease_token,
           existing_record.storage_lease_expires_at,
           existing_record.deleted_at)
       IS DISTINCT FROM
       ROW(restored_created_at, restored_updated_at, p_practice_id,
           restored_patient_id, restored_created_by, restored_appointment_id,
           restored_form_id, restored_expires_at, p_evidence->>'title',
           p_evidence->>'bodyText', 'signed', p_evidence->>'signerName',
           restored_signed_at, restored_signature_bytes,
           p_evidence->>'signatureSha256',
           p_evidence->>'signatureMethod',
           p_evidence->>'signerAttestationVersion',
           p_evidence->>'documentRenderVersion', restored_file_id,
           p_evidence->>'signedFileKey',
           p_evidence->>'signedFileChecksumSha256', restored_file_size,
           NULL, NULL, NULL, NULL, NULL, NULL, NULL)
    THEN
      RAISE EXCEPTION USING ERRCODE = '23505',
        MESSAGE = 'Signed consent evidence conflicts with an existing record';
    END IF;
    result_id := restored_evidence_id;
    was_inserted := false;
    RETURN NEXT;
    RETURN;
  END IF;

  INSERT INTO public.consent_requests (
    id, created_at, updated_at, practice_id, patient_id, created_by,
    appointment_id, form_id, token, token_hash, expires_at, title, body_text,
    status, signer_name, signed_at, signature_png_bytes, signature_sha256,
    signature_method, signer_attestation_version, document_render_version,
    storage_lease_token, storage_lease_expires_at, file_id, signed_file_key,
    signed_file_checksum_sha256, signed_file_size_bytes,
    signed_file_object_etag, signed_file_object_version_id, deleted_at
  ) VALUES (
    restored_evidence_id, restored_created_at, restored_updated_at,
    p_practice_id, restored_patient_id, restored_created_by,
    restored_appointment_id, restored_form_id, NULL, NULL,
    restored_expires_at, p_evidence->>'title', p_evidence->>'bodyText',
    'signed', p_evidence->>'signerName', restored_signed_at,
    restored_signature_bytes, p_evidence->>'signatureSha256',
    p_evidence->>'signatureMethod', p_evidence->>'signerAttestationVersion',
    p_evidence->>'documentRenderVersion', NULL, NULL, restored_file_id,
    p_evidence->>'signedFileKey', p_evidence->>'signedFileChecksumSha256',
    restored_file_size, NULL, NULL, NULL
  );

  result_id := restored_evidence_id;
  was_inserted := true;
  RETURN NEXT;
END
$fn$;
