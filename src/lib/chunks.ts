/**
 * Split document text into ~500-token pieces with a small overlap so answers
 * that straddle a boundary are still retrievable. We approximate tokens by
 * words (≈1.3 tokens/word) which is good enough for chunking.
 */
const TARGET_TOKENS = 500;
const OVERLAP_TOKENS = 50;
const WORDS_PER_TOKEN = 0.75; // ~1.33 words per token

export interface Chunk {
  content: string;
  page?: number;
}

function splitKeepParagraphs(text: string): string[] {
  // Keep paragraph structure; treat page breaks (\f) and blank lines as splits.
  return text
    .replace(/\f/g, "\n\n")
    .split(/\n{2,}/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export function chunkText(raw: string): Chunk[] {
  const clean = (raw || "").replace(/\r\n/g, "\n").trim();
  if (!clean) return [];

  const paragraphs = splitKeepParagraphs(clean);
  const chunks: Chunk[] = [];
  let current: string[] = [];
  let currentWords = 0;

  const flush = () => {
    const text = current.join("\n\n").trim();
    if (text) chunks.push({ content: text });
    current = [];
    currentWords = 0;
  };

  for (const para of paragraphs) {
    const words = para.split(/\s+/).length;
    const tokens = words * WORDS_PER_TOKEN;
    if (currentWords + tokens > TARGET_TOKENS && current.length) {
      flush();
      // carry a little overlap from the previous paragraph
      const overlapParas = current.slice(-1);
      current = overlapParas;
      currentWords = overlapParas.join(" ").split(/\s+/).length * WORDS_PER_TOKEN;
    }
    current.push(para);
    currentWords += tokens;
  }
  flush();

  // Guarantee no chunk exceeds the budget by hard-splitting long ones.
  const out: Chunk[] = [];
  for (const c of chunks) {
    const words = c.content.split(/\s+/);
    if (words.length <= TARGET_TOKENS / WORDS_PER_TOKEN) {
      out.push(c);
      continue;
    }
    const step = Math.floor(TARGET_TOKENS / WORDS_PER_TOKEN) - OVERLAP_TOKENS;
    for (let i = 0; i < words.length; i += step) {
      out.push({ content: words.slice(i, i + step + OVERLAP_TOKENS).join(" ") });
    }
  }
  return out;
}
