// Generated from the source of the Ignitify platform. Do not edit: the next export replaces this file.
declare const WEBHOOK_PROVIDERS: readonly [
	"stripe",
	"github",
	"shopify",
	"linear",
	"vercel",
	"sentry",
	"cal-com",
	"calendly"
];
type WebhookProvider = (typeof WEBHOOK_PROVIDERS)[number];
declare const WEBHOOK_VERIFY: {
	/** The platform's own signature headers. The default. */
	readonly IGNITIFY: "ignitify";
	/** The open Standard Webhooks format, with the `webhook-*` or the `svix-*` header names. */
	readonly STANDARD: "standard-webhooks";
	/** One header equals the secret. */
	readonly TOKEN: "token";
	/** The platform checks no signature: the task does. */
	readonly TASK: "task";
};
type WebhookVerify = (typeof WEBHOOK_VERIFY)[keyof typeof WEBHOOK_VERIFY] | WebhookProvider;
declare const WEBHOOK_PAYLOAD: {
	/** The run's payload is the JSON body. Only with `ignitify`, where it is the default. */
	readonly JSON: "json";
	/** The run's payload is a `WebhookEvent`. */
	readonly RAW: "raw";
};
type WebhookPayload = (typeof WEBHOOK_PAYLOAD)[keyof typeof WEBHOOK_PAYLOAD];
declare const SCHEDULE_OVERLAP: {
	readonly SKIP: "skip";
	readonly ALLOW: "allow";
};
type ScheduleOverlap = (typeof SCHEDULE_OVERLAP)[keyof typeof SCHEDULE_OVERLAP];
declare const TASK_CONFIG_SCHEMA_VERSION: 1;
/** A runtime a task may declare. TypeScript and JavaScript share the `node` row. */
export type RuntimeId = "node" | "python" | "go" | "rust";
export declare const isRuntimeId: (v: unknown) => v is RuntimeId;
interface TaskScheduleDeclaration {
	/** Slug grammar, unique in the file. It ties the entry to its schedule from one deploy to the next. */
	readonly name: string;
	readonly cron: string;
	readonly timezone?: string;
	readonly overlap?: ScheduleOverlap;
	/** Any JSON value, as a schedule body takes. Absent or `null` ⇒ `run.payload`, else `{}`. */
	readonly payload?: unknown;
	readonly preset?: string;
	readonly timeout_sec?: number;
	readonly deadline_sec?: number;
	readonly execution?: Record<string, unknown>;
}
interface TaskOnFinishDeclaration {
	/** An `https:` address. The server refuses one that a callback may not reach. */
	readonly url: string;
	/** The NAME of the vault secret that signs each callback, never its value. */
	readonly secret: string;
}
interface TaskWebhookDeclaration {
	/** Who checks a call, and how. Absent: `ignitify`, the platform's own signature. */
	readonly verify?: WebhookVerify;
	/** The NAME of the vault secret that the calls are checked with, never its value. Always there but with `task`, which has none. */
	readonly secret?: string;
	/** The header that holds the secret. Only with `token`, and required there. */
	readonly header?: string;
	/** What a run gets. Only with `ignitify`; every other value of `verify` gives a `WebhookEvent`. Absent: `json`. */
	readonly payload?: WebhookPayload;
}
interface TaskConfigFile {
	readonly schema_version: typeof TASK_CONFIG_SCHEMA_VERSION;
	readonly slug: string;
	readonly runtime: RuntimeId;
	/** Entry file. Absent ⇒ the runtime's default one. */
	readonly entry?: string;
	/** The declared execution nature: how the task runs, waits and is reached. */
	readonly execution?: Record<string, unknown>;
	/** Declared secret NAMES only; values are authored with `secret:set` and never live here. */
	readonly secrets?: readonly string[];
	readonly run?: {
		readonly payload?: Record<string, unknown>;
		readonly preset?: string;
		readonly timeout_sec?: number;
		/** The most seconds one try of a run may last: from `timeout_sec` up to the platform's multiple of it. */
		readonly deadline_sec?: number;
		/** The most runs of this task that may be active at the same time. Absent: only the plan's limits apply. */
		readonly concurrency?: {
			readonly limit: number;
		};
	};
	readonly schedules?: readonly TaskScheduleDeclaration[];
	readonly on_finish?: TaskOnFinishDeclaration;
	readonly webhook?: TaskWebhookDeclaration;
	/** How the platform builds the task. */
	readonly build?: {
		/**
		 * Hosts the BUILD may fetch from beyond the platform's own (official registries and
		 * GitHub): a private registry, a git server, a mirror. The egress grammar (exact names or a
		 * one-label `*.`). The tenant owns that risk, as with run-time egress.
		 */
		readonly allowed_hosts?: readonly string[];
		/**
		 * Files and directories from the upload that the build copies onto
		 * the code drive at the SAME relative path (`/app/<path>`): a static tool, a model file, data.
		 * Modes are masked (0755 with any exec bit, else 0644); setuid never survives. Counted in the
		 * image size and refused over the cap. A Debian tool (`ffmpeg`, `git`) is not shipped: list it in
		 * `system_packages`.
		 */
		readonly ship?: readonly string[];
		/**
		 * Debian package names the task needs at run time (`ffmpeg`, `git`, `wget`): bookworm `main`,
		 * no versions. The build installs them into a read-only packages drive that the task VM overlays on
		 * `/usr` and `/etc`. Written in any order, each name exactly as Debian spells it (lower case).
		 */
		readonly system_packages?: readonly string[];
	};
}
/**
 * The largest deploy upload the server accepts (a 413 above it). A client reads the whole tree into
 * memory before it packs it, so it stops at the same bound instead of reading gigabytes only to be
 * refused. The archive is an uncompressed tar, never smaller than its files' bytes, so a tree above
 * this cannot be accepted.
 */
export declare const UPLOAD_MAX_BYTES: number;
/** One file in the upload. `sha256` is the hex digest of the file's bytes. */
export interface SourceEntry {
	/**
	 * POSIX-relative path from the task root: `/` separators, no leading `/`, no `..`.
	 *
	 * A backslash is refused, not changed: convert a Windows path first.
	 */
	readonly path: string;
	/** Whether any execute bit is set. Preserved because a shipped tool must stay runnable. */
	readonly exec: boolean;
	readonly size: number;
	readonly sha256: string;
}
/** The upload ignore file at the task root. It can only ADD exclusions, and it is never uploaded itself. */
export declare const IGNORE_FILE = ".ignitifyignore";
export interface SourceScan {
	readonly entries: readonly SourceEntry[];
	/** Each entry's bytes, by path — read ONCE here, then hashed and packed. */
	readonly data: ReadonlyMap<string, Buffer>;
	/** Fatal: the upload must not proceed. */
	readonly errors: readonly string[];
	/** Non-fatal, but the author must see them — e.g. an excluded `.env`. */
	readonly warnings: readonly string[];
	/** Paths `.ignitifyignore` left out (a folder ends in `/`). Not part of the key: the files are not in `entries`. */
	readonly ignored: readonly string[];
	readonly totalBytes: number;
	/** The walk stopped at the size bound, so `entries` is a partial list: no check may judge the tree by it. */
	readonly truncated: boolean;
}
export type SourceSelection = {
	readonly ok: true;
	readonly scan: SourceScan;
} | {
	readonly ok: false;
	readonly errors: readonly string[];
	readonly warnings: readonly string[];
};
/**
 * Select the files of `taskDir`: its ignore rules, the walk, then the two files a build needs (the
 * lockfile and the entry file).
 *
 * @param config the parsed task config, or `null` when this client does not know its runtime: it
 *   then checks neither file, and the server, which knows its own runtimes, judges the upload
 */
export declare function selectSource(taskDir: string, config: Pick<TaskConfigFile, "runtime" | "entry"> | null): SourceSelection;
type TaskFileText = {
	readonly kind: "missing";
} | {
	readonly kind: "refused";
	readonly error: string;
} | {
	readonly kind: "text";
	readonly text: string;
};
/**
 * The root task config of `taskDir`: its path, and its text or why it is refused. `null` = the
 * directory holds no config.
 */
export declare function readTaskConfigText(taskDir: string): {
	readonly file: string;
	readonly read: Exclude<TaskFileText, {
		readonly kind: "missing";
	}>;
} | null;
/**
 * Pack the given files into a minimal, deterministic USTAR tarball, in memory. The caller passes
 * the bytes it already read (the source scan), so no file is read twice and nothing is written
 * to disk. Implemented in-process (no shell, no extra dep) so the bundle
 * step has no native/tool dependency and produces byte-stable output.
 *
 * ⭐ What a source tree needs, and nothing more:
 *   • MODE: `0755` when the file has any execute bit, else `0644`. That is the only
 *     bit the image keeps, so a shipped tool stays runnable. Nothing else of the mode is sent — setuid never leaves the client.
 *   • LONG NAMES: a name over the header's 100 bytes gets a PAX `path` record (typeflag `x`)
 *     before its header, instead of being refused. POSIX pax, read by every modern tar.
 *   • DIRECTORIES are not written: every member is a file, and its parents are implied.
 */
export declare function packTarball(files: readonly TarFile[]): Buffer;
interface TarFile {
	readonly name: string;
	readonly data: Buffer;
	readonly exec: boolean;
}
/**
 * Parse config text as **YAML 1.2 core** — the dialect every reader must use. JSON is a subset of
 * YAML 1.2, so `task.json` needs no second parser.
 *
 * A date stays text, `no` stays text, and `<<:` merge keys are not expanded. `1.10` is still read as
 * the number `1.1`, and `010` as `10`: put such a value in quotes.
 */
export declare function loadTaskConfigYaml(text: string, source: string): {
	readonly ok: true;
	readonly value: unknown;
} | {
	readonly ok: false;
	readonly error: string;
};

export {};
