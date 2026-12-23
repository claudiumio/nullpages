import book from "./lab-logos.json";

export interface LabLogo {
  id: string;
  name: string;
  logo: string;
}

interface LabEntry extends LabLogo {
  match: string[];
}

// The logo book is imported once at module load; lookups are a flat prefix scan with no I/O.
const PREFIXES = (book.labs as LabEntry[]).flatMap((entry) =>
  entry.match.map((prefix) => ({
    prefix: prefix.toLowerCase(),
    lab: { id: entry.id, name: entry.name, logo: entry.logo },
  })),
);

export function labForModel(baseModel: string): LabLogo | null {
  const name = baseModel.trim().toLowerCase();
  if (!name) return null;
  for (const { prefix, lab } of PREFIXES) {
    if (name.startsWith(prefix)) return lab;
  }
  return null;
}
