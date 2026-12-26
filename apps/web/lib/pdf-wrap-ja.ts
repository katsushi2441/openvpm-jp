import type { jsPDF } from "jspdf";

// 行の頭に置かない字・行の終わりに置かない字（日本語の禁則のうち、よく出るもの）
const NOT_AT_START =
  "、。，．・：；？！）］｝」』】〉》ーぁぃぅぇぉっゃゅょァィゥェォッャュョ々,.:;?!)]}%％";
const NOT_AT_END = "（［｛「『【〈《([{¥￥";

/**
 * 日本語の文を幅に合わせて折り返す。jsPDF の splitTextToSize は空白で区切るので、
 * 日本語では句読点が行の頭に来る。英数字の語は途中で切らない（幅より長いときだけ切る）。
 */
export function wrapJapaneseText(
  doc: jsPDF,
  text: string,
  width: number,
): string[] {
  const out: string[] = [];
  const cache = new Map<string, number>();
  const measure = (token: string) => {
    let w = cache.get(token);
    if (w === undefined) {
      w = doc.getTextWidth(token);
      cache.set(token, w);
    }
    return w;
  };
  for (const paragraph of text.replace(/\r\n?/g, "\n").split("\n")) {
    const tokens = (
      paragraph.match(/[A-Za-z0-9_@#&$.,:;/+'"%()\-]+|[\s\S]/gu) ?? []
    ).flatMap((token) =>
      measure(token) > width ? Array.from(token) : [token],
    );
    let line: string[] = [];
    let lineWidth = 0;
    for (const token of tokens) {
      const w = measure(token);
      if (line.length > 0 && lineWidth + w > width) {
        if (/^\s$/.test(token)) continue;
        const carry: string[] = [];
        // 句読点で始まる・開きかっこで終わるときは、前の字ごと次の行へ送る
        while (
          line.length > 1 &&
          (NOT_AT_START.includes((carry[0] ?? token)[0]!) ||
            NOT_AT_END.includes(line[line.length - 1]!.slice(-1))) &&
          carry.length < 4
        ) {
          carry.unshift(line.pop()!);
        }
        out.push(line.join("").trimEnd());
        line = carry;
        lineWidth = carry.reduce((sum, part) => sum + measure(part), 0);
      }
      line.push(token);
      lineWidth += w;
    }
    out.push(line.join("").trimEnd());
  }
  return out;
}
