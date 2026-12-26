import { UI_LANGUAGE } from "@/lib/i18n";

/** 日本語版だけに出す、ソースコードの案内（AGPL-3.0 第13条）。 */
export function SourceNoticeJa() {
  if (UI_LANGUAGE !== "ja") return null;
  return (
    <p className="mt-4 text-center text-xs text-muted-foreground">
      OpenVPM 日本語版（非公式）・AGPL-3.0・
      <a href="https://github.com/katsushi2441/openvpm-jp" className="underline">
        ソースコード
      </a>
    </p>
  );
}
