import "server-only";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { strFromU8, unzipSync } from "fflate";
import sharp from "sharp";
import { FILE_TYPES } from "../visa/files";

// Turns an uploaded document into something a language model can read: text,
// and pictures of images and PDF pages, since most passports are scans.

export type Block =
  { type: "text"; text: string } | { type: "image"; data: string; mimeType: "image/jpeg" };

const MAX_TEXT = 30_000;
const MAX_SIDE = 1400;
export const PAGES_AT_ONCE = 3;
/** Uploads come from strangers: never unpack more than this from an Office file. */
const MAX_UNPACKED = 20 * 1024 * 1024;

const text = (value: string): Block => ({
  type: "text",
  text:
    value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}\n[Cut off: the text is longer.]` : value,
});

async function picture(data: Buffer | Uint8Array): Promise<Block> {
  const jpeg = await sharp(data)
    .rotate() // Phone photos carry their rotation separately.
    .resize(MAX_SIDE, MAX_SIDE, { fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#fff" })
    .jpeg({ quality: 78 })
    .toBuffer();
  return { type: "image", data: jpeg.toString("base64"), mimeType: "image/jpeg" };
}

async function readPdf(data: Buffer, firstPage: number): Promise<Block[]> {
  const [{ getDocument }, { createCanvas }] = await Promise.all([
    import("pdfjs-dist/legacy/build/pdf.mjs"),
    import("@napi-rs/canvas"),
  ]);
  const assets = path.join(process.cwd(), "node_modules", "pdfjs-dist");
  const folder = (name: string) => `${pathToFileURL(path.join(assets, name)).href}/`;
  const task = getDocument({
    data: new Uint8Array(data),
    standardFontDataUrl: folder("standard_fonts"),
    cMapUrl: folder("cmaps"),
    wasmUrl: folder("wasm"),
    verbosity: 0,
  });
  try {
    const pdf = await task.promise;
    if (firstPage > pdf.numPages) return [text(`This PDF has only ${pdf.numPages} pages.`)];
    const lastPage = Math.min(pdf.numPages, firstPage + PAGES_AT_ONCE - 1);
    const blocks: Block[] = [
      text(
        `Pages ${firstPage} to ${lastPage} of ${pdf.numPages}.` +
          (lastPage < pdf.numPages ? ` Ask again with page ${lastPage + 1} for more.` : ""),
      ),
    ];
    for (let number = firstPage; number <= lastPage; number++) {
      const page = await pdf.getPage(number);
      const words = (await page.getTextContent()).items
        .map((item) => ("str" in item ? item.str + (item.hasEOL ? "\n" : " ") : ""))
        .join("")
        .trim();
      if (words) blocks.push(text(`Text on page ${number}:\n${words}`));
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: MAX_SIDE / Math.max(size.width, size.height) });
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({
        canvas: canvas as unknown as HTMLCanvasElement,
        viewport,
      }).promise;
      blocks.push(await picture(canvas.toBuffer("image/png")));
    }
    return blocks;
  } finally {
    await task.destroy();
  }
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
const plain = (xml: string) =>
  xml.replace(/<[^>]*>/g, "").replace(/&(#x?[\da-f]+|\w+);/gi, (whole, name: string) => {
    if (name[0] !== "#") return ENTITIES[name] ?? whole;
    const code =
      name[1].toLowerCase() === "x" ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : "";
  });

/** The named parts of a Word or Excel file, which is a zip of XML files. */
function unpack(data: Buffer, wanted: RegExp): Map<string, string> {
  let total = 0;
  const parts = unzipSync(new Uint8Array(data), {
    filter: ({ name, originalSize }) => {
      if (!wanted.test(name)) return false;
      total += originalSize;
      if (total > MAX_UNPACKED) throw new Error("Too large to unpack");
      return true;
    },
  });
  return new Map(Object.entries(parts).map(([name, bytes]) => [name, strFromU8(bytes)]));
}

function readWord(data: Buffer) {
  const xml =
    unpack(data, /^word\/document\d*\.xml$/)
      .values()
      .next().value ?? "";
  return plain(
    xml
      .replace(/<w:tab\b[^>]*\/>/g, "\t")
      .replace(/<w:br\b[^>]*\/>/g, "\n")
      .replace(/<\/w:tc>/g, "\t")
      .replace(/<\/w:p>/g, "\n"),
  ).trim();
}

function readExcel(data: Buffer) {
  const parts = unpack(data, /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/);
  const shared = [
    ...(parts.get("xl/sharedStrings.xml") ?? "").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g),
  ].map((match) => plain(match[1]));
  const sheets = [...parts].filter(([name]) => name.includes("worksheets"));
  return sheets
    .map(([name, xml]) => {
      const rows = [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) =>
        [...row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)]
          .map(([, attributes, content = ""]) => {
            const value = plain(/<v\b[^>]*>([\s\S]*?)<\/v>/.exec(content)?.[1] ?? "");
            if (/\bt="s"/.test(attributes)) return shared[Number(value)] ?? "";
            return /\bt="inlineStr"/.test(attributes) ? plain(content) : value;
          })
          .join("\t"),
      );
      return `Sheet ${/\d+/.exec(name)?.[0]}:\n${rows.join("\n")}`;
    })
    .join("\n\n");
}

/** `page` is where to start in a PDF. */
export async function readDocument(type: string, data: Buffer, page = 1): Promise<Block[]> {
  try {
    switch (type) {
      case FILE_TYPES.png.mime:
      case FILE_TYPES.jpg.mime:
        return [await picture(data)];
      case FILE_TYPES.pdf.mime:
        return await readPdf(data, page);
      case FILE_TYPES.docx.mime:
        return [text(readWord(data) || "This Word file has no text.")];
      case FILE_TYPES.xlsx.mime:
        return [text(`${readExcel(data)}\n(Excel stores dates as day numbers counted from 1900.)`)];
      default:
        return [text(data.toString("utf8"))];
    }
  } catch {
    return [text("This document couldn't be opened. It may be damaged or password protected.")];
  }
}
