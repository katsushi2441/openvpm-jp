import { jsPDF } from "jspdf";
import { UI_LANGUAGE } from "@/lib/i18n";
import { BASE_PATH } from "@/lib/base-path";

// jsPDF の標準の書体には日本語の字が無い。日本語版だけ、IPAex ゴシックを読み込んで全部の PDF に使う。
export const PDF_FONT_JA = "IPAexGothic";

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(s);
}

/** 使う書体の名前を返す。読み込めなければ標準の書体に戻す。 */
export async function preparePdfFont(fallback: string): Promise<string> {
  if (UI_LANGUAGE !== "ja" || typeof window === "undefined") return fallback;
  try {
    const res = await fetch(`${BASE_PATH}/fonts/ipaexg.ttf`);
    if (!res.ok) return fallback;
    registerPdfFont(toBase64(await res.arrayBuffer()));
    return PDF_FONT_JA;
  } catch {
    return fallback;
  }
}

export function registerPdfFont(base64: string) {
  (jsPDF.API as unknown as { events: unknown[] }).events.push([
    "addFonts",
    function (this: jsPDF) {
      this.addFileToVFS("ipaexg.ttf", base64);
      // 太字と斜体の書体は無いので、同じ書体を当てる
      for (const style of ["normal", "bold", "italic", "bolditalic"]) {
        this.addFont("ipaexg.ttf", PDF_FONT_JA, style);
      }
    },
  ]);
}
