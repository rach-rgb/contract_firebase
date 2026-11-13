/** Split text on blank lines and pack paragraphs into chunks of at most maxChars. */
export function chunkText(text: string, maxChars: number): string[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current = "";

  const flush = () => {
    if (current) chunks.push(current);
    current = "";
  };

  for (const para of paragraphs) {
    for (const piece of splitLong(para, maxChars)) {
      if (current && current.length + piece.length + 2 > maxChars) flush();
      current = current ? `${current}\n\n${piece}` : piece;
    }
  }
  flush();
  return chunks;
}

function splitLong(para: string, maxChars: number): string[] {
  if (para.length <= maxChars) return [para];
  const sentences = para.match(/[^.!?。\n]+[.!?。]?\s*/g) ?? [para];
  const out: string[] = [];
  let cur = "";
  for (const s of sentences) {
    if (s.length > maxChars) {
      if (cur) out.push(cur);
      cur = "";
      for (let i = 0; i < s.length; i += maxChars) out.push(s.slice(i, i + maxChars));
    } else if (cur.length + s.length > maxChars) {
      out.push(cur);
      cur = s;
    } else {
      cur += s;
    }
  }
  if (cur) out.push(cur);
  return out;
}
