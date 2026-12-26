import { z } from "zod";
import { UI_LANGUAGE } from "./index";

/**
 * Form checks without their own message ("String must contain at least 1
 * character(s)") in the UI language. English keeps Zod's own wording.
 */
const jaErrorMap: z.ZodErrorMap = (issue, ctx) => {
  const unit = "type" in issue && issue.type === "string" ? "文字" : "type" in issue && issue.type === "array" ? "件" : "";
  switch (issue.code) {
    case "invalid_type":
      return { message: issue.received === "undefined" || issue.received === "null" ? "入力されていない項目があります。" : "入力の形式が正しくありません。" };
    case "too_small":
      if (issue.type === "string" && Number(issue.minimum) === 1) return { message: "入力されていない項目があります。" };
      if (issue.type === "date") break;
      return { message: issue.inclusive === false ? `${issue.minimum} より大きい値にしてください。` : `${issue.minimum}${unit}以上にしてください。` };
    case "too_big":
      if (issue.type === "date") break;
      return { message: issue.inclusive === false ? `${issue.maximum} より小さい値にしてください。` : `${issue.maximum}${unit}以内にしてください。` };
    case "invalid_string":
      if (issue.validation === "email") return { message: "メールアドレスの形式が正しくありません。" };
      if (issue.validation === "url") return { message: "URL の形式が正しくありません。" };
      return { message: "入力の形式が正しくありません。" };
    case "invalid_enum_value":
    case "invalid_literal":
    case "invalid_union":
    case "invalid_union_discriminator":
      return { message: "選べない値が入っています。" };
    case "unrecognized_keys":
    case "invalid_date":
    case "not_multiple_of":
    case "not_finite":
    case "custom":
      return { message: "入力の形式が正しくありません。" };
  }
  return { message: ctx.defaultError };
};

if (UI_LANGUAGE === "ja") z.setErrorMap(jaErrorMap);
