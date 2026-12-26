import { z } from "zod";
import {
  AUTH_PASSWORD_MAX_LENGTH,
  AUTH_PASSWORD_MIN_LENGTH,
} from "./auth-password-policy";
import { tx } from "@/lib/i18n";

export { AUTH_PASSWORD_MAX_LENGTH, AUTH_PASSWORD_MIN_LENGTH };

export const authPasswordInput = z
  .string()
  .min(
    AUTH_PASSWORD_MIN_LENGTH,
    tx("Password must be at least {AUTH_PASSWORD_MIN_LENGTH} characters.", { AUTH_PASSWORD_MIN_LENGTH: AUTH_PASSWORD_MIN_LENGTH })
  )
  .max(
    AUTH_PASSWORD_MAX_LENGTH,
    tx("Password must be at most {AUTH_PASSWORD_MAX_LENGTH} characters.", { AUTH_PASSWORD_MAX_LENGTH: AUTH_PASSWORD_MAX_LENGTH })
  );
