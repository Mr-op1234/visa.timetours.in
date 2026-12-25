// Upload rules, shared by the browser (quick feedback) and the server (enforced).

export type FileInfo = { id: string; field: string; name: string; type: string; size: number };

export const FILE_TYPES = {
  png: { extensions: ["png"], mime: "image/png" },
  jpg: { extensions: ["jpg", "jpeg"], mime: "image/jpeg" },
  pdf: { extensions: ["pdf"], mime: "application/pdf" },
  xlsx: {
    extensions: ["xlsx"],
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  },
  csv: { extensions: ["csv"], mime: "text/csv" },
  docx: {
    extensions: ["docx"],
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  },
} as const;

export type FileType = keyof typeof FILE_TYPES;

export const SCANS: FileType[] = ["png", "jpg", "pdf"];

export const MAX_FILES = 5;
export const MAX_FILE_MB = 10;
export const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

const extensions = (types: FileType[]) => types.flatMap((type) => [...FILE_TYPES[type].extensions]);

/** "PNG, JPG, JPEG or PDF" */
function listTypes(types: FileType[]) {
  const names = extensions(types).map((extension) => extension.toUpperCase());
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0];
}

export const fileAccept = (types: FileType[]) =>
  extensions(types).map((extension) => `.${extension}`).join(",");

export const fileRules = (types: FileType[]) =>
  `${listTypes(types)}. Up to ${MAX_FILES} files, ${MAX_FILE_MB} MB each.`;

export const FILE_ERRORS = {
  size: `This file is larger than ${MAX_FILE_MB} MB.`,
  empty: "This file is empty.",
  count: `You can upload up to ${MAX_FILES} files. Remove one to add another.`,
  content: "This file is damaged, locked with a password, or not the type its name says. Save it again and retry.",
  macros: "Files with macros can't be uploaded. Save a copy without macros and retry.",
  closed: "This application can no longer be changed.",
};

/** The type a file's name claims, if it is one of those allowed. */
export function typeFromName(name: string, types: FileType[]): FileType | undefined {
  const extension = name.split(".").at(-1)?.toLowerCase() ?? "";
  return name.includes(".") ? types.find((type) => extensions([type]).some((e) => e === extension)) : undefined;
}

/** Problems that can be seen from the name and size alone. */
export function fileProblem(name: string, size: number, types: FileType[]): string | undefined {
  if (!typeFromName(name, types)) return `Only ${listTypes(types)} files can be uploaded here.`;
  if (size === 0) return FILE_ERRORS.empty;
  if (size > MAX_FILE_BYTES) return FILE_ERRORS.size;
}

export const formatSize = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
