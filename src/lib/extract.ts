/**
 * Extract plain text from an uploaded document. Native for .txt/.md/.csv;
 * uses `mammoth` for .docx and `pdf-parse` for .pdf. PDFs that are scanned
 * images need OCR, which is out of scope for v1 (the job marks them failed).
 */
export async function extractText(
  name: string,
  buffer: Uint8Array,
): Promise<{ text: string; pages?: number }> {
  const lower = name.toLowerCase();
  if (lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv")) {
    return { text: new TextDecoder("utf-8", { fatal: false }).decode(buffer) };
  }
  if (lower.endsWith(".docx")) {
    const mammoth = await import("mammoth");
    const res = await mammoth.extractRawText({ buffer: Buffer.from(buffer) });
    return { text: res.value };
  }
  if (lower.endsWith(".pdf")) {
    const mod = await import("pdf-parse");
    // pdf-parse default export
    const pdfParse: any = (mod as any).default ?? mod;
    const data = await pdfParse(Buffer.from(buffer));
    return { text: data.text ?? "", pages: data.numpages ?? undefined };
  }
  throw new Error(`Unsupported file type: ${name}`);
}
