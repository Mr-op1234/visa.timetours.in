import { deleteFileFor, readFileFor } from "@/lib/files";
import { getVisitor } from "@/lib/visitor";

export async function GET(_request: Request, { params }: RouteContext<"/api/files/[id]">) {
  const visitor = await getVisitor();
  const file = visitor && (await readFileFor(visitor, (await params).id));
  if (!file) return new Response("File not found", { status: 404 });

  // Images and PDFs open in the browser; anything else is downloaded.
  const show = file.type.startsWith("image/") || file.type === "application/pdf";
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": file.type,
      "Content-Length": String(file.size),
      "Content-Disposition": `${show ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(file.name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function DELETE(_request: Request, { params }: RouteContext<"/api/files/[id]">) {
  const visitor = await getVisitor();
  if (!visitor) return new Response(null, { status: 401 });
  const deleted = await deleteFileFor(visitor, (await params).id);
  return new Response(null, { status: deleted ? 204 : 404 });
}
