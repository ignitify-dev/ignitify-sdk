// Runs on Ignitify, in a MicroVM of its own. It has no network and no access to your application.
export interface Payload {
  /** Your own id. The application finds its row with it when the run ends. */
  readonly import_id: string;
  /** `email,name` on each line. This small reader knows no quoted fields. */
  readonly csv: string;
}

export interface Problem {
  readonly line: number;
  readonly reason: string;
}

export interface Result {
  readonly rows: number;
  readonly valid: number;
  /** At most the first 20: a result has a size limit. */
  readonly problems: readonly Problem[];
}

const MAX_PROBLEMS = 20;
const EMAIL = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

export async function run({ csv }: Payload): Promise<Result> {
  const lines = csv.split(/\r?\n/);
  const seen = new Set<string>();
  const problems: Problem[] = [];
  let rows = 0;
  for (const [index, text] of lines.entries()) {
    if (text.trim() === '') continue;
    rows += 1;
    const reason = problemOf(text, seen);
    if (reason !== null) problems.push({ line: index + 1, reason });
  }
  return { rows, valid: rows - problems.length, problems: problems.slice(0, MAX_PROBLEMS) };
}

function problemOf(text: string, seen: Set<string>): string | null {
  const [email = '', name = ''] = text.split(',').map((field) => field.trim());
  if (!EMAIL.test(email)) return 'the e-mail address is not valid';
  if (name === '') return 'the name is missing';
  const key = email.toLowerCase();
  if (seen.has(key)) return 'the e-mail address is there twice';
  seen.add(key);
  return null;
}
