import { sectionsOf } from "@/lib/extra-forms";
import { addFile } from "@/lib/files";
import { getVisitor } from "@/lib/visitor";
import { allowedFileTypes } from "@/lib/visa/answers";
import { FILE_ERRORS, fileProblem, MAX_FILE_BYTES } from "@/lib/visa/files";

const fail = (status: number, error: string) => Response.json({ error }, { status });

/** Reads the body, giving up as soon as it passes the limit. */
async function readLimited(body: ReadableStream<Uint8Array>): Promise<Buffer | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.length;
    if (size > MAX_FILE_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

// One file per request: the file is the body, its name is in X-File-Name.
export async function POST(request: Request, { params }: RouteContext<"/api/applications/[id]/files">) {
  const visitor = await getVisitor();
  if (!visitor) return fail(401, "You've been signed out. Sign in and try again.");

  const { id } = await params;
  const field = new URL(request.url).searchParams.get("field") ?? "";
  const types = allowedFileTypes(sectionsOf(id), field);
  let name = "";
  try {
    name = decodeURIComponent(request.headers.get("x-file-name") ?? "");
  } catch {}
  if (!types || !name || !request.body) return fail(400, "Something went wrong. Try again.");

  const declared = Number(request.headers.get("content-length") ?? 1);
  const problem = fileProblem(name, declared, types);
  if (problem) return fail(problem === FILE_ERRORS.size ? 413 : 400, problem);

  const data = await readLimited(request.body);
  if (!data) return fail(413, FILE_ERRORS.size);
  if (!data.length) return fail(400, FILE_ERRORS.empty);

  const result = await addFile(visitor, id, field, name, data, types);
  return "error" in result ? fail(400, result.error) : Response.json(result);
}
