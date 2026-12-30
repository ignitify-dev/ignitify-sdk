// Generated from the source of the Ignitify platform. Do not edit: the next export replaces this file.
declare const SCHEDULE_TENANT_STATUSES: readonly [
	"active",
	"paused"
];
type ScheduleTenantStatus = (typeof SCHEDULE_TENANT_STATUSES)[number];
export declare const TENANT_PATHS: {
	readonly TASKS: "/tasks";
	readonly TASK_BY_ID: (id: string) => string;
	readonly TASK_DELETION_PREVIEW: (id: string) => string;
	readonly DEPLOYMENTS: "/deployments";
	readonly DEPLOYMENT_BY_ID: (id: string) => string;
	readonly DEPLOYMENT_LOGS: (id: string) => string;
	readonly RUNS: "/runs";
	readonly RUN_BY_ID: (id: string) => string;
	readonly RUN_CANCEL: (id: string) => string;
	readonly RUN_LOGS: (id: string) => string;
	readonly RUN_TIMELINE: (id: string) => string;
	readonly RUN_FAILURES: "/runs/failures";
	readonly WHOAMI: "/whoami";
	readonly PACKAGE_ADVICE: "/packages/advice";
	readonly VMS: "/vms";
	readonly VM_BY_ID: (id: string) => string;
	readonly HOOKS: "/hooks";
	readonly TRIGGER: "/hooks/trigger";
	readonly TRIGGER_HOOK: (hookId: string) => string;
	readonly SECRETS: "/secrets";
	readonly SECRET_BY_NAME: (name: string) => string;
	readonly SCHEDULES: "/schedules";
	readonly SCHEDULE_PREVIEW: "/schedules/preview";
	readonly SCHEDULE_BY_ID: (id: string) => string;
	readonly USAGE: "/usage";
	readonly USAGE_LINES: "/usage/lines";
	readonly USAGE_SERIES: "/usage/series";
	readonly TASK_HOOKS: (id: string) => string;
	readonly TASK_CURRENT_DEPLOYMENT: (id: string) => string;
	readonly DEPLOYMENT_NOTIFY: (id: string) => string;
	readonly HOOK_BY_ID: (id: string) => string;
	readonly READYZ: "/readyz";
	readonly LIVEZ: "/livez";
	readonly AUTH_DEVICE: "/auth/device";
	readonly AUTH_DEVICE_TOKEN: "/auth/device/token";
	readonly AUTH_KEY: "/auth/key";
	readonly NOTIFICATIONS: "/notifications";
	readonly USERS: "/users";
	readonly USER_BY_ID: (name: string) => string;
	readonly GROUPS: "/groups";
	readonly GROUP_BY_ID: (name: string) => string;
	readonly GROUP_PERMISSION: (name: string, permission: string) => string;
	readonly GROUP_USER: (name: string, user: string) => string;
	readonly KEYS: "/keys";
	readonly KEY_BY_ID: (id: string) => string;
};
/** The header of a 429 or 503 that says when to ask again (delta seconds or an HTTP date). */
export declare const RETRY_AFTER_HEADER = "Retry-After";
/**
 * The request header a client sets on a mutating tenant request to make a repeat safe: the server
 * stores a 2xx answer and replays it for the same key. It is not a promise of exactly one run: in rare
 * cases a second run is still possible. A deploy ignores the key. Header names are case-insensitive on
 * the wire.
 */
export declare const IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
/** The response header (value `true`) on an answer the server REPLAYED for a repeated key. */
export declare const IDEMPOTENT_REPLAYED_HEADER = "Idempotent-Replayed";
/** Whether the server accepts `key` as an idempotency key: 8 to 255 URL-safe characters. Pure. */
export declare function isValidIdempotencyKey(key: string): boolean;
/**
 * The precondition of a create-only write: `If-None-Match: *` means "only if no current value
 * exists" (RFC 9110 13.1.2). Without it the write is an upsert; with it an existing name is a 412.
 */
export declare const IF_NONE_MATCH_HEADER = "If-None-Match";
export declare const IF_NONE_MATCH_ANY = "*";
declare const RUN_STATUSES: readonly [
	"PENDING",
	"PROVISIONING",
	"RUNNING",
	"COMPLETED",
	"FAILED",
	"CANCELLED",
	"RETRYING"
];
export type RunStatus = (typeof RUN_STATUSES)[number];
/**
 * The run statuses by name, for code that writes `RUN_STATUS.FAILED` instead of a bare string.
 * Never index this object with untrusted input: `raw in RUN_STATUS` accepts `toString` and
 * `__proto__`. Compare with its values instead.
 */
export declare const RUN_STATUS: {
	readonly PENDING: "PENDING";
	readonly PROVISIONING: "PROVISIONING";
	readonly RUNNING: "RUNNING";
	readonly COMPLETED: "COMPLETED";
	readonly FAILED: "FAILED";
	readonly CANCELLED: "CANCELLED";
	readonly RETRYING: "RETRYING";
};
declare const TERMINAL_RUN_STATUSES: readonly [
	"COMPLETED",
	"FAILED",
	"CANCELLED"
];
/** A status a run ends in. */
export type TerminalRunStatus = (typeof TERMINAL_RUN_STATUSES)[number];
/**
 * Is this status terminal? Takes a plain `string` on purpose: a status read back from
 * storage or the wire is untyped text, and an unrecognised one must be answerable. It returns false, so the
 * caller treats it as still live and warns. Pure.
 */
export declare function isTerminalRunStatus(status: string): boolean;
declare const DEPLOYMENT_STATUSES: readonly [
	"BUILDING",
	"READY",
	"FAILED",
	"ARCHIVED"
];
export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];
/** The deployment statuses by name. The same warning as `RUN_STATUS`: never index it with caller input. */
export declare const DEPLOYMENT_STATUS: {
	readonly BUILDING: "BUILDING";
	readonly READY: "READY";
	readonly FAILED: "FAILED";
	readonly ARCHIVED: "ARCHIVED";
};
declare const WALLET_STATES: readonly [
	"healthy",
	"low",
	"empty",
	"stopped"
];
type WalletState = (typeof WALLET_STATES)[number];
/** A notify signing secret shorter than this is refused: 32 characters of hex is 128 bits. */
export declare const NOTIFY_SECRET_MIN_LENGTH = 32;
/** The rows one page of a `created_at`-ordered list holds when the caller names no `limit`. */
export declare const PAGE_LIMIT_DEFAULT = 50;
/** The most rows one page holds: a larger `limit` is clamped to this. */
export declare const PAGE_LIMIT_MAX = 100;
/**
 * PURE. The page size a list answers for a raw `limit` query value. A missing, non-numeric or below-1
 * value means the default; a fraction is floored; a large value is clamped to `maxLimit`. The server
 * and its clients share it, so a client can tell a full page (more rows may follow) from the last one.
 */
export declare function effectivePageLimit(raw: unknown, maxLimit?: number): number;
/** The payload of a run that a webhook call started, for every `webhook.verify` but `ignitify`. */
export interface WebhookEvent {
	/** When the call arrived, in Unix seconds. Compare a signed time with this, not with the clock of the run. */
	readonly received_at: number;
	/** The headers of the call, in lower case. Without secrets, connection headers and a signature the platform checked. */
	readonly headers: Readonly<Record<string, string>>;
	/** The body as it arrived. Parse this text; it is what the sender signed. */
	readonly raw_body: string;
}
/** The fixed catalogue. Read and write are separate for every resource; a delete is a write. */
export declare const PERMISSION: {
	readonly TASKS_READ: "tasks.read";
	readonly TASKS_WRITE: "tasks.write";
	readonly DEPLOYMENTS_READ: "deployments.read";
	readonly DEPLOYMENTS_WRITE: "deployments.write";
	readonly RUNS_READ: "runs.read";
	readonly RUNS_WRITE: "runs.write";
	readonly SECRETS_READ: "secrets.read";
	readonly SECRETS_WRITE: "secrets.write";
	readonly HOOKS_READ: "hooks.read";
	readonly HOOKS_WRITE: "hooks.write";
	readonly SCHEDULES_READ: "schedules.read";
	readonly SCHEDULES_WRITE: "schedules.write";
	readonly USAGE_READ: "usage.read";
};
export type Permission = (typeof PERMISSION)[keyof typeof PERMISSION];
declare const ACCESS_REFUSAL: {
	/** 403: the key's user lacks the route's permission; the body names it (`needed`). */
	readonly PERMISSION_DENIED: "permission-denied";
	/** 403: a user key called a route that only an owner key may call. */
	readonly OWNER_REQUIRED: "owner-required";
	/** 404: no live user of that name in this tenant. */
	readonly USER_NOT_FOUND: "user-not-found";
	/** 404: no group of that name in this tenant. */
	readonly GROUP_NOT_FOUND: "group-not-found";
	/** 409: a user or group name already used. */
	readonly NAME_TAKEN: "name-taken";
	/** 400: a permission not in the catalogue (the markers included). */
	readonly UNKNOWN_PERMISSION: "unknown-permission";
};
type AccessRefusalReason = (typeof ACCESS_REFUSAL)[keyof typeof ACCESS_REFUSAL];
/** One key as a list shows it. Never the raw key. */
export interface AccessKey {
	readonly resource_id: string;
	readonly user: string | null;
	readonly label: string | null;
	readonly created_at: string;
	readonly last_used_at: string | null;
	readonly expires_at: string | null;
}
/** One user as a list shows it. */
export interface AccessUser {
	readonly resource_id: string;
	readonly name: string;
	readonly created_at: string;
}
/** One group as a list shows it, with its permissions. */
export interface AccessGroup {
	readonly resource_id: string;
	readonly name: string;
	readonly permissions: readonly Permission[];
	readonly created_at: string;
}
/** `POST /users`. */
export interface UserCreateRequest {
	readonly name: string;
}
/** `GET /users`: live users only. */
export interface UserListResponse {
	readonly users: readonly AccessUser[];
}
/** `GET /users/:id` (`:id` is the name): the user's groups, effective permissions and live keys. */
export interface UserGetResponse extends AccessUser {
	readonly groups: readonly string[];
	readonly permissions: readonly Permission[];
	readonly keys: readonly AccessKey[];
}
/** `DELETE /users/:id`: the user is removed, and every key of the user is revoked in the same transaction. */
export interface UserRemoveResponse {
	readonly removed: string;
	readonly revoked_keys: readonly string[];
}
/** `POST /groups`. `permissions` is checked against the catalogue (`unknown-permission`). */
export interface GroupCreateRequest {
	readonly name: string;
	readonly permissions: readonly string[];
}
/** `GET /groups`. */
export interface GroupListResponse {
	readonly groups: readonly AccessGroup[];
}
/**
 * `GET /groups/:id`, and the answer of every group write (`POST /groups` (201),
 * `PUT`/`DELETE /groups/:id/permissions/:permission`, `PUT`/`DELETE /groups/:id/users/:userId`):
 * the group as it is now, with its users' names.
 */
export interface GroupGetResponse extends AccessGroup {
	readonly users: readonly string[];
}
/** `DELETE /groups/:id`: the group and its memberships are gone; users and keys are untouched. */
export interface GroupDeleteResponse {
	readonly deleted: string;
}
/** `POST /keys`: a key for a user. Owner keys come from `ignitify login`, never from here. */
export interface KeyCreateRequest {
	readonly user: string;
	readonly label: string;
}
/**
 * `POST /keys` (201). `raw_key` is shown once. A replay of the same idempotent request answers
 * `raw_key: null` with `secret_redacted: true`: the key was not stored, so revoke it and create another.
 */
export interface KeyCreateResponse {
	readonly resource_id: string;
	readonly user: string;
	readonly label: string;
	readonly raw_key: string | null;
	readonly secret_redacted?: true;
}
/** The query parameters of `GET /keys`. `USER` = a user's name: only that user's keys. */
export declare const KEY_LIST_QUERY: {
	readonly USER: "user";
};
/** `GET /keys[?user=]`: live keys of the tenant, owner and user keys. */
export interface KeyListResponse {
	readonly keys: readonly AccessKey[];
}
/** `DELETE /keys/:id` (`:id` is the key's `resource_id`). */
export interface KeyRevokeResponse {
	readonly revoked: string;
}
interface WhoamiAccess {
	/** The calling key's `resource_id` (`key_…`). */
	readonly key: string;
	/** The key's user name; `null` = an owner key. */
	readonly user: string | null;
	/** The user's groups, by name. Empty for an owner key. */
	readonly groups: readonly string[];
	/** The permissions the key holds: the union of the user's groups, or the whole catalogue for an owner key. */
	readonly permissions: readonly Permission[];
}
declare const ADVICE_VERDICTS: readonly [
	"ok",
	"heavy",
	"unusable",
	"companion-missing"
];
type AdviceVerdict = (typeof ADVICE_VERDICTS)[number];
type AdviceProvider = "anthropic" | "gemini";
declare const ADVICE_UNAVAILABLE_REASONS: readonly [
	"disabled",
	"budget",
	"busy"
];
type AdviceUnavailableReason = (typeof ADVICE_UNAVAILABLE_REASONS)[number];
export interface PackageAdviceRequest {
	/** Debian package names, at most 64. A name that is not valid answers 400. */
	readonly names: readonly string[];
	/** The runtime of the task, as `task.yaml` names it. */
	readonly runtime: string;
}
interface PackageAdviceItem {
	/** Always one of the request's names. */
	readonly name: string;
	readonly verdict: AdviceVerdict;
	/** Plain text, no URLs, no control bytes. */
	readonly note: string;
	readonly suggest: readonly string[];
	/** What this package adds to the packages drive, compressed, in MiB; `null` when unusable or unknown. */
	readonly drive_mib: number | null;
	readonly source: "cache" | "llm";
	/** `false` when the second review of this answer could not run, so trust it less. */
	readonly reviewed: boolean;
}
interface BuildEstimate {
	/** `reused`: this tenant already holds the drive (0 s). `measured`: earlier builds of this exact list. `model`: size × a rate. */
	readonly basis: "reused" | "measured" | "model";
	readonly extra_build_seconds: {
		readonly low: number;
		readonly high: number;
	};
	/** The sum the estimate used. */
	readonly drive_mib: number;
	/** The tier's image store cap in MiB; `null` when the tier is unlimited. */
	readonly cap_mib: number | null;
	readonly fits_cap: boolean;
	/** Names left out of the estimate: unusable, or no known size. */
	readonly excluded: readonly string[];
	readonly applies_to: string;
}
export interface PackageAdviceResponse {
	readonly advice: readonly PackageAdviceItem[];
	/** `null` when nothing usable is in the list. */
	readonly estimate: BuildEstimate | null;
	readonly llm: {
		readonly calls: number;
		readonly analyst: AdviceProvider | null;
		readonly judge: AdviceProvider | null;
		readonly cached_names: number;
	};
	/** New names no model could answer for (no key, a failed call, an unusable answer). The review never blocks anything. */
	readonly unavailable: readonly string[];
}
export declare const API_ERROR: {
	/** 400: the request could not be read (also the last-resort handler). Extra: `field` when known. */
	readonly BAD_REQUEST: "bad-request";
	/** 400: the JSON body did not parse. */
	readonly INVALID_JSON: "invalid-json";
	/** 400: a deploy that is not a multipart/form-data request. */
	readonly NOT_MULTIPART: "not-multipart";
	/** 400: a name (slug, secret name, label) breaks its grammar. Extra: `field` when known. */
	readonly INVALID_NAME: "invalid-name";
	/** 400: the `Idempotency-Key` header is malformed. */
	readonly IDEMPOTENCY_KEY_INVALID: "idempotency-key-invalid";
	/** 400: a read cursor this list or this run's output did not return. */
	readonly INVALID_CURSOR: "invalid-cursor";
	/** 400: a timeline cursor this run's timeline did not return. */
	readonly INVALID_TIMELINE_CURSOR: "invalid-timeline-cursor";
	/** 400: `days` is not a whole number of days from 1 up. */
	readonly INVALID_DAYS: "invalid-days";
	/** 400: `wait_sec` is not whole seconds in the long-poll range. */
	readonly INVALID_WAIT: "invalid-wait";
	/** 400: a notification list `filter` that is not one of the filters. */
	readonly INVALID_FILTER: "invalid-filter";
	/** 400: a notification list `kind` that is not one of the kinds. */
	readonly INVALID_KIND: "invalid-kind";
	/** 400: a list `limit` that is not a whole number from 1 up. */
	readonly INVALID_LIMIT: "invalid-limit";
	/** 401: no `Authorization: Bearer <key>` header (or an empty one). */
	readonly KEY_MISSING: "key-missing";
	/** 401: the key is unknown or revoked. */
	readonly KEY_INVALID: "key-invalid";
	/** 401: a device key not used for its lifetime; the client logs in again. */
	readonly KEY_EXPIRED: "key-expired";
	/** 401: a tenant app read with no live session. */
	readonly SIGNED_OUT: "signed-out";
	/** 401: a hook trigger whose signature does not verify. */
	readonly INVALID_SIGNATURE: "invalid-signature";
	/** 403: the tenant is disabled (a disabled tenant may still read). */
	readonly TENANT_DISABLED: "tenant-disabled";
	/** 403: the tenant has no tier grant (an unfinished onboarding). */
	readonly NO_TIER_GRANT: "no-tier-grant";
	/** 403 on a run, 400 on a deploy: the tier withholds a capability. A deploy whose file asks for
	 *  schedules or webhooks that the tier does not sell gets 403 with `field`, the key of the file. */
	readonly CAPABILITY_DENIED: "capability-denied";
	/** 403 on a run, 400 on a deploy: a declared number is above the plan limit. */
	readonly CEILING_EXCEEDED: "ceiling-exceeded";
	/** 403: the person denied the device sign-in. */
	readonly DEVICE_LOGIN_DENIED: "device-login-denied";
	/** 403: a tenant app read another site sent. */
	readonly CROSS_SITE: "cross-site";
	/** 403: a session write whose CSRF token or origin does not match. */
	readonly CSRF: "csrf";
	/** 403: the signed-in account is disabled. */
	readonly ACCOUNT_DISABLED: "account-disabled";
	/** 403: the signed-in account has no live workspace. */
	readonly NO_WORKSPACE: "no-workspace";
	/** 404: no route has this method and path (a hidden route answers the same). */
	readonly ROUTE_NOT_FOUND: "route-not-found";
	readonly TASK_NOT_FOUND: "task-not-found";
	readonly DEPLOYMENT_NOT_FOUND: "deployment-not-found";
	readonly RUN_NOT_FOUND: "run-not-found";
	readonly VM_NOT_FOUND: "vm-not-found";
	readonly KEY_NOT_FOUND: "key-not-found";
	readonly SECRET_NOT_FOUND: "secret-not-found";
	readonly HOOK_NOT_FOUND: "hook-not-found";
	readonly SCHEDULE_NOT_FOUND: "schedule-not-found";
	/** 404: a device code that is unknown or already used (the same words for both). */
	readonly DEVICE_CODE_UNKNOWN: "device-code-unknown";
	/** 409: a task with this slug already exists for this tenant. */
	readonly TASK_SLUG_TAKEN: "task-slug-taken";
	/** 409: a request with this `Idempotency-Key` is still running; retry shortly. */
	readonly IDEMPOTENCY_IN_PROGRESS: "idempotency-in-progress";
	/** 409: the deployment is still building, or its build failed. */
	readonly DEPLOYMENT_NOT_BOOTABLE: "deployment-not-bootable";
	/**
	 * The task has no READY deployment. 404 from `GET /tasks/:id/deployments/current` and from
	 * `POST /runs` with `task` (there is no current deployment to read or to run); 409 from the hook
	 * trigger (the hook exists, a run cannot start now).
	 */
	readonly NO_READY_DEPLOYMENT: "no-ready-deployment";
	/** 409: a bidirectional deployment already runs its one VM. Extras: `vm_id`, `pinned`. */
	readonly BIDIRECTIONAL_BUSY: "bidirectional-busy";
	/** 409: the run has already finished. Extra: `status`. */
	readonly RUN_ALREADY_TERMINAL: "run-already-terminal";
	/** 409: the act destroys a pinned VM and needs force. Extras: `residency`, `age_ms` where known. */
	readonly FORCE_REQUIRED: "force-required";
	/** 409: the run never got a VM, so it has no output to read. */
	readonly RUN_NEVER_RAN: "run-never-ran";
	/** 409: the deployment's build left no console to read. */
	readonly NO_BUILD_CONSOLE: "no-build-console";
	/** 409: the deployment this request joined vanished in a race; a retry succeeds. */
	readonly DEPLOYMENT_RACE: "deployment-race";
	/** 409: `task.yaml` declares this schedule or callback; edit the file and deploy it. */
	readonly MANAGED_BY_TASK_YAML: "managed-by-task-yaml";
	/** 410: the device code expired before a person approved it. */
	readonly DEVICE_CODE_EXPIRED: "device-code-expired";
	/** 410: the host that ran this VM is no longer in service. */
	readonly HOST_GONE: "host-gone";
	/** 410: the host no longer holds this run's output. */
	readonly NO_FILE: "no-file";
	/** 412: `POST /secrets` with `If-None-Match: *` names a secret that exists; nothing changed. */
	readonly SECRET_EXISTS: "secret-exists";
	/** 413: the whole request body is over the app-wide limit. */
	readonly BODY_TOO_LARGE: "body-too-large";
	/** 413: a deploy upload (or one of its fields) is over its limit. */
	readonly UPLOAD_TOO_LARGE: "upload-too-large";
	/** 413: a secret value is over the maximum size. */
	readonly SECRET_TOO_LARGE: "secret-too-large";
	/** 413: a run or hook payload is over the configured maximum. */
	readonly PAYLOAD_TOO_LARGE: "payload-too-large";
	/** 415: a webhook trigger whose body is not JSON (`content-type` is not `application/json`). */
	readonly UNSUPPORTED_MEDIA_TYPE: "unsupported-media-type";
	/** 431: the headers of a webhook call that its run would get are over the maximum size. */
	readonly HEADERS_TOO_LARGE: "headers-too-large";
	/** 422: this `Idempotency-Key` was used for a different request. */
	readonly IDEMPOTENCY_KEY_REUSED: "idempotency-key-reused";
	/** 422: a hook trigger whose delivery id (`x-ignitify-delivery`) already came with another body.
	 *  No run is made and the first run stays; a new event needs a new id. */
	readonly DELIVERY_ID_REUSED: "delivery-id-reused";
	/** 429: a protective rate limit (the API, a hook, package advice, tenant app reads), every deploy upload slot taken, or a server with too much work waiting. */
	readonly RATE_LIMITED: "rate-limited";
	/** 429: the source spent its failed-authentication budget. Never retried: the key is bad. */
	readonly AUTH_THROTTLED: "auth-throttled";
	/** 429: too many device sign-ins started from this network. */
	readonly DEVICE_START_LIMITED: "device-start-limited";
	/** 429: too many open waits on this run, this tenant or this server. */
	readonly WAIT_REFUSED: "wait-refused";
	/** 429: a device poll came too early; wait `interval` seconds. */
	readonly SLOW_DOWN: "slow-down";
	/**
	 * 429 or 403: a hook trigger the account may not run. The one answer a hook's sender gets for every
	 * refusal about the account (a limit, the credit, a capability, a ceiling, the account's state): the
	 * sender is a third party, so it does not say which. 429: a later call can pass, with `Retry-After`
	 * when a clock knows when; 403: only the owner can change it. The tenant's own doors answer the
	 * true reason.
	 */
	readonly ACCOUNT_LIMIT: "account-limit";
	/** 500: a server bug; the detail is in the server log only. */
	readonly INTERNAL_ERROR: "internal-error";
	/** 502: the host that holds the output cannot read it from an offset. */
	readonly AGENT_OUTDATED_CURSOR: "agent-outdated-cursor";
	/** 502: the host that holds a log could not serve it. `error` is the host's word (`host-unreachable` for a transport failure). */
	readonly HOST_LOG_UNREADABLE: "host-log-unreadable";
	/** 503: the secret vault is not enabled on this platform. */
	readonly VAULT_DISABLED: "vault-disabled";
	/** 503: the hook's sealed secret did not open. */
	readonly HOOK_SECRET_UNAVAILABLE: "hook-secret-unavailable";
	/** 503: device sign-in is not available now. */
	readonly DEVICE_LOGIN_UNAVAILABLE: "device-login-unavailable";
	/** 503: the server cannot serve the read now (busy or draining); retry after `Retry-After`. */
	readonly OBS_UNAVAILABLE: "obs-unavailable";
	/** 503: this server's configuration is out of date, so it accepts no new work. Extra: `detail`. */
	readonly CONFIG_DRIFT: "config-drift";
	/** 503: the payment provider cannot be reached now. */
	readonly BILLING_UNAVAILABLE: "billing-unavailable";
	/**
	 * 503: a deploy waited too long for its turn and was undone, or the server is stopping.
	 * Retry after `Retry-After`: the server dedups a deploy by its content.
	 */
	readonly DEPLOY_BUSY: "deploy-busy";
	/** 503: a run waited too long for its turn and was undone; no run was made.
	 *  Retry after `Retry-After` (with the same idempotency key, if one was sent). A hook trigger
	 *  answers it also when the platform has no room for the run, then without `Retry-After`. */
	readonly ADMISSION_BUSY: "admission-busy";
};
type ApiErrorCode = (typeof API_ERROR)[keyof typeof API_ERROR];
/**
 * The limit refusals: a closed set, like a status enum. Status 429, except `pinned-host-capacity`
 * (503) and the credit refusals of a prepaid tenant (402).
 */
export declare const REFUSAL_REASON: {
	readonly TASK_QUOTA: "task-quota";
	readonly DEPLOYMENT_QUOTA: "deployment-quota";
	readonly IMAGE_STORE_QUOTA: "image-store-quota";
	readonly SECRET_QUOTA: "secret-quota";
	readonly WEBHOOK_QUOTA: "webhook-quota";
	readonly SCHEDULE_QUOTA: "schedule-quota";
	readonly API_KEY_QUOTA: "api-key-quota";
	readonly CONCURRENT_RUN_QUOTA: "concurrent-run-quota";
	readonly RUN_UNIT_QUOTA: "run-unit-quota";
	readonly TASK_CONCURRENCY_LIMIT: "task-concurrency-limit";
	readonly RUN_RATE_QUOTA: "run-rate-quota";
	readonly DEPLOYMENT_RATE_QUOTA: "deployment-rate-quota";
	readonly MONTHLY_EGRESS_QUOTA: "monthly-egress-quota";
	readonly MONTHLY_COMPUTE_QUOTA: "monthly-compute-quota";
	readonly PINNED_TENANT_CAP: "pinned-tenant-cap";
	readonly PINNED_HOST_CAPACITY: "pinned-host-capacity";
	readonly SCHEDULE_BACKLOG_CAP: "schedule-backlog-cap";
	/** The wallet is out of credits (empty or stopped): no run and no deploy until a credit. */
	readonly CREDIT_EXHAUSTED: "credit-exhausted";
	/** A prepaid tenant with no wallet: no run and no deploy before its first credit. */
	readonly NO_CREDIT_YET: "no-credit-yet";
};
type RefusalReason = (typeof REFUSAL_REASON)[keyof typeof REFUSAL_REASON];
/** Every `reason` an error body may carry: this catalogue, the tier limits, access and advice refusals. */
export type ApiErrorReason = ApiErrorCode | RefusalReason | AccessRefusalReason | AdviceUnavailableReason;
/** An error answer of the tenant API. Extras are flat top-level fields. */
export interface ApiErrorBody {
	readonly error: string;
	readonly reason: ApiErrorReason;
	readonly [extra: string]: unknown;
}
interface ExplainedLimit {
	readonly column: string;
	/** The tier's own value: a number, or `unlimited` when the tier sets none. */
	readonly tier: number | "unlimited";
	readonly host_default: number | null;
	readonly enforced: number | null;
	readonly winner: string;
	readonly host_key: string;
	readonly clamped: boolean;
}
declare const USAGE_AXES: readonly [
	"compute",
	"network",
	"network_in",
	"disk",
	"scratch",
	"runs",
	"pin",
	"build"
];
export type UsageAxis = (typeof USAGE_AXES)[number];
type UsageReconciliation = "equality" | "inequality" | "none";
/** One metered fact, in the uniform shape. */
export interface UsageLine {
	readonly axis: UsageAxis;
	readonly vm_id: string | null;
	readonly run_id: string | null;
	readonly deployment_id: string | null;
	/** The window this quantity was measured over. `window_end` is null while it is open. */
	readonly window_start: string | null;
	readonly window_end: string | null;
	readonly quantity: number;
	readonly unit: string;
	/** What kind of line it is, in the words of its axis: a phase, a series, a task slug or a status. */
	readonly detail: string | null;
}
interface UsageTotal {
	readonly axis: UsageAxis;
	readonly unit: string;
	/** SUM of the lines the same filters select, so a filtered statement totals its own lines. */
	readonly quantity: number;
	readonly lines: number;
	readonly reconciliation: UsageReconciliation;
	/** The running total, or null when there is none to compare against. */
	readonly counter: number | null;
	/** `counter - quantity`. Null whenever `counter` is. For `runs` this is the in-flight gap. */
	readonly drift: number | null;
	/** False when a `vm` or `run` filter makes the comparison unsound. */
	readonly reconcilable: boolean;
}
/**
 * The statement of one period: the totals and the counters. The lines behind it have their own
 * request (`UsageLinesPage`): a month can hold a million of them.
 */
export interface UsageReport {
	readonly tenant_id: string;
	readonly period: string;
	readonly filtered: boolean;
	readonly totals: readonly UsageTotal[];
	/** The counters of the whole period, whatever the filters. */
	readonly counters: UsageCounters;
}
/** One page of the lines behind a statement, ordered by axis name and then by when each was first written. */
export interface UsageLinesPage {
	readonly tenant_id: string;
	readonly period: string;
	readonly lines: readonly UsageLine[];
	/** Send it back as `cursor`, with the same filters, for the next page. `null` on the last page. */
	readonly next_cursor: string | null;
}
interface UsageCounters {
	readonly runs_started: number;
	readonly deployments_created: number;
	/**
	 * ⚠️ APPROXIMATE BY DESIGN: counted in memory and saved from time to time, so some can be missing. ⛔ It
	 * is never used for a limit or a charge. Label it "approx" wherever it is shown.
	 */
	readonly api_requests_approx: number;
	readonly net_egress_bytes: number;
}
interface MonthlyLimitLine {
	readonly axis: "egress" | "compute";
	readonly unit: "bytes" | "seconds";
	/** As the plan counts it: a plan can count a compute second on a large VM size more than once; `text` then says how. */
	readonly used: number;
	/**
	 * `false` = the plan does not include this axis at all (egress on a plan with no outbound
	 * network): `limit` and `remaining` are `0`, `percent` is `null`, and `text` says "not included".
	 * Read it before `limit`: a `null` limit means "no limit", the opposite.
	 */
	readonly included: boolean;
	/** `null` = this tier has no limit on this axis. */
	readonly limit: number | null;
	readonly remaining: number | null;
	/** Whole percent of the limit used; `null` when there is no limit or the axis is not included. */
	readonly percent: number | null;
	/** One short human line, e.g. `egress: 1.2 GiB of 5.0 GiB used (24%), 3.8 GiB left`. */
	readonly text: string;
}
/**
 * The `capacity` field on an accepted run or deployment request, and on `whoami`.
 *
 * The numbers count the tenant's monthly ALLOWANCE period: it starts at the purchase
 * and renews at each paid renewal of the plan; a tenant with no paid plan renews monthly from its
 * sign-up. It is not the UTC calendar month that `ignitify usage` and the invoices use.
 */
export interface CapacityReport {
	/** The `YYYY-MM` UTC month the period starts in. */
	readonly period: string;
	/** The start of the period (ISO): the numbers count from here. */
	readonly period_start: string;
	/** The end of the period (ISO): the numbers start again from 0. `null` = at the next paid renewal, not known yet. */
	readonly resets_at: string | null;
	readonly limits: readonly MonthlyLimitLine[];
	readonly usage_command: string;
}
interface WhoamiLimits {
	readonly max_tasks: number | null;
	readonly max_running_vms: number | null;
	/** The units the tenant's active runs may use at once; `usage.active_units` is what they use. */
	readonly max_units: number | null;
	readonly max_pinned_vms: number | null;
	/** The tenant image store cap; `usage.total_image_bytes` is what it holds. */
	readonly max_total_image_bytes: number | null;
	readonly max_storage_mib: number;
	/** PLATFORM-WIDE, the same for every tenant: the most bytes passed INTO a task (the run payload). */
	readonly max_payload_bytes: number;
	/** PLATFORM-WIDE, the same for every tenant: the largest body of a webhook call. Absent from an older server, whose limit is `max_payload_bytes`. */
	readonly max_webhook_body_bytes?: number;
	/** PLATFORM-WIDE, the same for every tenant: the most bytes a task sends BACK (result, error, chunk). */
	readonly max_result_bytes: number;
}
interface WhoamiUsage {
	readonly task_count: number;
	readonly active_runs: number;
	/** The active runs' units: each run counts its preset's weight (`unit_weights`). */
	readonly active_units: number;
	readonly deployment_count: number;
	readonly total_image_bytes: number;
	/** Permanently-held standby VMs: slots this tenant occupies while idle. */
	readonly pinned_vms: number;
	/** OUT bytes this month — the number `monthly_egress_bytes` counts. */
	readonly net_egress_bytes: number;
	/** Deployments created this month, exact: counted in the deploy's own transaction. */
	readonly deployments_created: number;
	/**
	 * API requests this month. ⚠️ APPROXIMATE by design: counted in memory and saved from time to time,
	 * so some can be missing. Label it so wherever it is shown. Never a limit, never a charge.
	 */
	readonly api_requests_approx: number;
}
interface WhoamiCredit {
	readonly state: WalletState;
	/** The credits available, 0 or more. */
	readonly balance_credits: number;
	/** The credits owed, 0 or more; a later purchase pays it first. Running work not yet charged is not in it. */
	readonly owed_credits: number;
	/**
	 * The credits used since the first one was added, with two decimals; running work not yet charged
	 * is not in it. An older server does not send it.
	 */
	readonly used_credits?: number;
}
export interface WhoamiResponse {
	readonly tenant_id: string;
	readonly resource_id: string;
	readonly name: string;
	readonly status: string;
	/** WHY a disabled tenant is disabled; `null` while it is active. */
	readonly status_reason: string | null;
	readonly tier: {
		readonly name: string;
		readonly version: number;
	};
	readonly bound_by: string;
	readonly limits: WhoamiLimits;
	/** The units one run of each preset the tier allows uses (preset name → weight). */
	readonly unit_weights: Readonly<Record<string, number>>;
	/** The FULL resolved entitlement, rendered generically in wire-key order. `null` = unlimited. */
	readonly policy: Readonly<Record<string, unknown>>;
	/** What will ACTUALLY be enforced, by limit name. */
	readonly enforced: readonly ExplainedLimit[];
	/** The calendar-month counters (the accounting month). Not what the monthly limits count. */
	readonly usage: WhoamiUsage;
	/** The two monthly limits of the current allowance period: used, limit, left, reset. */
	readonly capacity: CapacityReport;
	/**
	 * The calling key, its user, the user's groups and the permissions the key holds. Set by `GET /whoami`
	 * (a key). Absent on the web account page (a session, no key) and from an older server.
	 */
	readonly access?: WhoamiAccess;
	/**
	 * The workspace's credits; `null` when it has no wallet. Set by `GET /whoami` for a key that
	 * holds `usage.read`. Absent for any other key, on the web account page (its own credits block)
	 * and from an older server.
	 */
	readonly credit?: WhoamiCredit | null;
}
/** `POST /tasks` (201). `revived` is `true` when the slug was a deleted task's and that same task is back. */
export interface TaskCreateResponse {
	readonly task_id: string;
	readonly resource_id: string;
	readonly revived?: true;
}
/** One task as the API shows it. */
export interface Task {
	readonly id: string;
	readonly resource_id: string;
	readonly tenant_id: string;
	readonly slug: string;
	readonly created_at: string;
	readonly updated_at: string;
	readonly deleted_at: string | null;
}
/** `GET /tasks`. */
export interface TaskListResponse {
	readonly tasks: readonly Task[];
}
/** `DELETE /tasks/:id` — the cascade, counted. */
export interface TaskDeleteResponse {
	readonly deleted: {
		readonly task_id: string;
		readonly deployments: number;
		readonly runs: number;
		/** VMs torn down because they served one of the deleted deployments. */
		readonly vms: number;
		/** Active pins (paid, permanently held VMs) given up by the delete. */
		readonly forfeited_pins: number;
	};
}
/** `GET /tasks/:id/deletion-preview` — what a delete WOULD destroy, from the same plan. */
export interface TaskDeletionPreviewResponse {
	readonly task_id: string;
	readonly deployments: number;
	readonly runs: number;
	/** Only the runs still live; `vm_id` only when one was provisioned. */
	readonly live_runs: readonly {
		readonly id: string;
		readonly status: string;
		readonly vm_id?: string;
	}[];
}
/** One deployment as the API shows it. The secret that signs its callback is never in it. */
export interface Deployment {
	readonly id: string;
	readonly resource_id: string;
	readonly tenant_id: string;
	readonly task_id: string;
	readonly task_slug: string;
	readonly content_hash: string;
	readonly runtime: string;
	readonly status: string;
	/** Declared secret NAMES, never values. */
	readonly secrets: readonly string[] | null;
	/**
	 * The `execution` block the deploy declared, or `null` when it declared none. It is not in the
	 * content hash, so a redeploy can change it on the same deployment.
	 */
	readonly execution: Readonly<Record<string, unknown>> | null;
	/** The deploy's `run.preset`, `run.timeout_sec` and `run.deadline_sec`, or `null` when it declared none. Like
	 *  `execution`, a run that does not name them gets them, and a redeploy can change them. */
	readonly run_preset: string | null;
	readonly run_timeout_sec: number | null;
	readonly run_deadline_sec: number | null;
	/** The deploy's `run.concurrency.limit`: how many runs of the task may be active when a run of this deployment
	 *  starts. `null` when it declared none. A redeploy can change it. */
	readonly run_concurrency_limit: number | null;
	/** The schedules the deploy's `task.yaml` declares, without their payloads; empty when it declares none. */
	readonly declared_schedules: readonly DeclaredSchedule[];
	/** Why the async build failed; meaningful only while `status` is FAILED. */
	readonly failure_reason: string | null;
	readonly notify_url: string | null;
	/** `true`: the callback comes from `on_finish` in `task.yaml`. `false`: set by hand, or none. */
	readonly notify_declared: boolean;
	/** How the calls of the webhook in `task.yaml` are checked (`webhook.verify`); `null` when the file declares no webhook. */
	readonly webhook_verify: string | null;
	/** The vault name `webhook.secret` declares, never a value; `null` with no webhook, or when the task checks its calls. */
	readonly webhook_secret_name: string | null;
	/** The header that holds the secret; only with `token`. */
	readonly webhook_header: string | null;
	/** What a run of that webhook gets: `json` or `raw`; `null` with no webhook. */
	readonly webhook_payload: string | null;
	/** Bytes the image occupies in the store: `0` when none is present, `null` when present but unknown. */
	readonly image_bytes: number | null;
	readonly image_present: boolean;
	/** The first upload of this content. A redeploy of the same content keeps it. */
	readonly created_at: string;
	/** When the latest build was accepted. A redeploy of the same content moves it. */
	readonly admitted_at: string;
	readonly updated_at: string;
	readonly deleted_at: string | null;
}
/** `POST /deployments` — 202 a build was queued, 200 a reuse or a join (`reused: true`). */
export interface DeploymentCreateResponse {
	readonly deployment_id: string;
	/** Absent only when the server could not read the accepted deployment back. */
	readonly resource_id?: string;
	readonly status: string;
	readonly reused: boolean;
	/** The tenant's monthly limits. */
	readonly capacity: CapacityReport;
}
/** `GET /deployments` — the tenant's WHOLE image store footprint, whatever page was asked for. */
export interface DeploymentListResponse {
	readonly deployments: readonly Deployment[];
	readonly tenant_total_bytes: number;
	/** The tenant image store cap; `null` = unlimited. */
	readonly tenant_limit_bytes: number | null;
}
interface DeploymentPackages {
	/** `build.system_packages`, normalised (sorted, duplicates removed). */
	readonly names: readonly string[];
	/**
	 * The drive the task VM mounts; `null` while the build has not stored it, and after the platform moved to a newer
	 * base image. It counts in the image store quota.
	 */
	readonly drive: {
		readonly snapshot: string;
		readonly bytes: number;
	} | null;
}
/**
 * `GET /deployments/:id` — the projection, plus per-request fields (also the build poll target).
 * `GET /tasks/:id/deployments/current` answers the same body for the task's newest READY deployment.
 */
export interface DeploymentGetResponse extends Deployment {
	readonly integrity: "ok" | "missing" | "building" | "failed";
	/** `null` when the deployment names no system packages. */
	readonly system_packages: DeploymentPackages | null;
}
/** `DELETE /deployments/:id` — the cascade, counted. */
export interface DeploymentDeleteResponse {
	readonly deleted: {
		readonly deployment_id: string;
		readonly runs: number;
		readonly vms: number;
		readonly forfeited_pins: number;
	};
}
/**
 * Why the platform, not the owner, cancelled a run. `RunAnswer.cancel_cause` shows it only on a CANCELLED
 * run: a run that posts its result in its grace time ends COMPLETED or FAILED.
 */
export declare const RUN_CANCEL_CAUSE: {
	readonly CREDIT_EXHAUSTED: "credit-exhausted";
};
export type RunCancelCause = (typeof RUN_CANCEL_CAUSE)[keyof typeof RUN_CANCEL_CAUSE];
/**
 * Why a PENDING run has not started. `free-plan-full`: runs of the free plan hold all the places of that
 * plan. `deployment-busy`: the deployment runs one VM at a time, and another run uses it. `capacity`: the
 * run waits for room. A client shows `RunWaiting.text`, so a reason it does not know needs no words of its own.
 */
export declare const RUN_WAIT_REASON: {
	readonly FREE_PLAN_FULL: "free-plan-full";
	readonly DEPLOYMENT_BUSY: "deployment-busy";
	readonly CAPACITY: "capacity";
};
export type RunWaitReason = (typeof RUN_WAIT_REASON)[keyof typeof RUN_WAIT_REASON];
/** Why a queued run waits, and until when. */
export interface RunWaiting {
	readonly reason: RunWaitReason;
	/** Since when this try of the run waits (ISO). */
	readonly since: string;
	/** From this time on a run that has not started can end as FAILED (ISO). It is not an expected start. A paid run
	 *  that waits longer than its first window gets a later time, and a full server can end it before that. */
	readonly until: string;
	/** The sentence to show, worded by the server. */
	readonly text: string;
}
/** One run as the API shows it. */
export interface RunAnswer {
	readonly id: string;
	readonly resource_id: string;
	readonly correlation_id: string | null;
	readonly deployment_id: string;
	readonly tenant_id: string;
	readonly vm_id: string | null;
	readonly status: string;
	readonly task_name: string | null;
	readonly preset: string;
	readonly timeout_sec: number;
	readonly deadline_sec: number | null;
	readonly payload: unknown;
	/** `true` in a list, for a payload too large for a page (`payload` is `null` then); `GET /runs/:id` gives it. Else absent. */
	readonly payload_omitted?: true;
	readonly result: unknown;
	readonly execution: Readonly<Record<string, unknown>> | null;
	readonly instructions: unknown;
	readonly boot_fingerprint: string;
	readonly progress: unknown;
	readonly started_at: string | null;
	readonly cancel_deadline_at: string | null;
	/** Why the platform cancelled the run; `null` unless the run is CANCELLED for a platform cause. */
	readonly cancel_cause: RunCancelCause | null;
	/** The recurring schedule that started the run, as its `sch_` handle; null for any other run. */
	readonly schedule_id: string | null;
	/** The slot that schedule fired for (ISO); null exactly when `schedule_id` is. */
	readonly scheduled_for: string | null;
	readonly attempt_count: number | undefined;
	readonly failure_attempt_count: number | undefined;
	readonly updated_at: string;
	readonly created_at: string;
	readonly deleted_at: string | null;
	/**
	 * Why a PENDING run waits. Only the answers about one run carry it (`GET /runs/:id` and its timeline),
	 * never a list. Absent in every other status, on a run that is not to wait (`on_busy: reject`; it is
	 * PENDING only while no server takes work), and when the reason could not be read.
	 */
	readonly waiting?: RunWaiting;
}
/**
 * Something the platform changed about a run on the way in, and the caller should know.
 * `storage-clamped`: the task asked for less scratch disk than its preset's default, so the run
 * gets the default (MiB). The key is omitted when there is nothing to say.
 */
export interface RunNotice {
	readonly code: "storage-clamped";
	readonly preset: string;
	readonly requested: number;
	readonly effective: number;
}
/**
 * What `POST /runs` starts: a task, or one deployment of it. Exactly one of the two forms.
 *
 * `task` (a slug, id or resource id) runs the task's current deployment, its newest READY one. Its
 * bytes do not name a deployment, so a repeat with the same idempotency key stays the same request
 * after a new deploy. `deployment_id` runs that deployment; `task_name` must be the slug of its task.
 */
export type RunTarget = {
	readonly task: string;
	readonly deployment_id?: never;
	readonly task_name?: never;
} | {
	readonly task?: never;
	readonly deployment_id: string;
	readonly task_name: string;
};
/**
 * The `POST /runs` body. A run setting it leaves out (`timeout_sec`, `preset`, `execution`) is the
 * deployment's stored `task.yaml` value, else the platform default. The server checks every value.
 */
export type RunCreateRequest = RunTarget & {
	readonly payload: unknown;
	readonly timeout_sec?: number;
	/** A hard wall-clock deadline in seconds from VM bind; at least the run's `timeout_sec`. */
	readonly deadline_sec?: number;
	readonly preset?: string;
	/** The declared task nature; it replaces the deployment's stored block whole. */
	readonly execution?: unknown;
	/** `queue` or `reject`; set on the run's `execution` block. */
	readonly on_busy?: string;
	/** Schedule the run for this ISO-8601 instant instead of now: the answer is `RunScheduledResponse`. */
	readonly at?: string;
};
/** `POST /runs` without `at` (201) — the run was queued. */
export interface RunSubmittedResponse {
	readonly run_id: string;
	readonly resource_id: string;
	readonly status: string;
	readonly capacity: CapacityReport;
	readonly notices?: readonly RunNotice[];
}
/** `POST /runs` with `at` (202) — a SCHEDULE, not a run: no `run_id` exists yet. */
export interface RunScheduledResponse {
	readonly schedule_id: string;
	readonly fires_at: string;
	readonly capacity: CapacityReport;
	/** Decided at submit; the fire-time run applies the same clamp, silently. */
	readonly notices?: readonly RunNotice[];
}
/** `GET /runs` — rows under the named key. */
export interface RunListResponse {
	readonly runs: readonly RunAnswer[];
}
interface RunLogsResponse {
	readonly run_id: string;
	readonly bytes: string;
	readonly lines: number;
	readonly truncated: boolean;
}
/**
 * `GET /deployments/:id/logs`: the build's own output as raw text, read on demand and never stored by
 * the platform.
 */
export interface DeploymentLogsResponse {
	readonly deployment_id: string;
	readonly bytes: string;
	readonly lines: number;
	readonly truncated: boolean;
}
/**
 * The query of the two stops that can need force: `POST /runs/:id/cancel` and `DELETE /vms/:id`.
 * `force` set to `TRUE` stops now and is required for a pinned VM; any other value is no force.
 * `grace_ms` asks a run cancel for a drain window in milliseconds.
 */
export declare const STOP_QUERY: {
	readonly FORCE: "force";
	readonly GRACE_MS: "grace_ms";
	readonly TRUE: "true";
};
/** `POST /runs/:id/cancel`. A graceful drain answers `draining` + the grace ACTUALLY armed. */
export interface RunCancelResponse {
	readonly cancelled: {
		readonly run_id: string;
		readonly prior_state: string;
		/** RUNNING while draining (nothing is cancelled yet), else CANCELLED. */
		readonly status: string;
		readonly vm_id: string | null;
		readonly draining?: true;
		readonly grace_ms?: number;
	};
}
/** One VM as `GET /vms` and `GET /vms/:id` show it. `nature` and `guest` are for display. */
export interface Vm {
	readonly vm_id: string;
	readonly tenant_id: string;
	readonly deployment_id: string;
	/** `null` when the deployment was deleted. */
	readonly task_slug: string | null;
	readonly preset: string;
	/** `auto` · `pinned`. */
	readonly residency: string;
	/** `busy` · `idle` · `pinned-standby`. */
	readonly state: string;
	readonly booted_at: string;
	readonly age_ms: number;
	/** ms idle in standby; `null` while busy. */
	readonly idle_ms: number | null;
	/** A pinned VM whose idle warning was issued. */
	readonly idle_warning: boolean;
	readonly boot_fingerprint: string;
	readonly nature: unknown;
	readonly guest: unknown;
}
/** A pin whose VM did not survive a restart: a record, not a VM. */
export interface LostPin {
	readonly vm_id: string;
	readonly tenant_id: string;
	readonly deployment_id: string;
	readonly task_slug: string;
	readonly boot_fingerprint: string;
	readonly state: string;
	readonly pinned_at: string;
	readonly lost_at: string | null;
}
/** An active pin whose VM is not in `vms`: which server process holds it, and when that process was last seen. */
export interface RemotePin {
	readonly vm_id: string;
	readonly tenant_id: string;
	readonly deployment_id: string;
	readonly task_slug: string;
	readonly boot_fingerprint: string;
	readonly state: string;
	readonly pinned_at: string;
	readonly driver_id: string | null;
	readonly driver_seen_at: string | null;
	readonly driver_stale: boolean;
}
/** `GET /vms` — every ACTIVE pin is named exactly once: in `vms` or in `remote_pins`. */
export interface VmListResponse {
	readonly vms: readonly Vm[];
	readonly lost_pins: readonly LostPin[];
	readonly remote_pins: readonly RemotePin[];
}
/** `DELETE /vms/:id`. The optional keys only for a pin whose VM is not in `vms`. */
export interface VmDeleteResponse {
	readonly deleted: {
		readonly vm_id: string;
		readonly residency: string;
		readonly failed_runs: number;
		readonly pin_already_released?: boolean;
		readonly teardown?: string;
	};
}
/**
 * `POST /tasks/:id/hooks` (201). `secret` exists only in this reply: no other
 * answer shows it. `url` is the trigger PATH (`/hooks/trigger/<hook_id>`); the caller knows
 * the address it reached the server by. A replay of the same idempotent request answers
 * `secret: null` with `secret_redacted: true`: the secret was not stored, so delete the hook and
 * create another.
 */
export interface HookCreateResponse {
	readonly resource_id: string;
	readonly hook_id: string;
	readonly secret: string | null;
	readonly url: string;
	readonly secret_redacted?: true;
}
/** One hook as the list and `GET /hooks/:id` show it: never the secret. `id` is the `after_id` page cursor. */
export interface HookAnswer {
	readonly id: string;
	readonly task_id: string;
	readonly resource_id: string;
	readonly hook_id: string;
	/** `true`: `task.yaml` declares it. `false`: made by hand. */
	readonly declared: boolean;
	/** Who checks its calls, and how: a value of `webhook.verify`. */
	readonly verify: string;
	/** The vault secret a declared webhook is checked with, by name; `null`: made by hand, or the task checks its calls. */
	readonly secret_name: string | null;
	/** The header that holds the secret; only with `token`. */
	readonly header: string | null;
	/** What its runs get: `json`, the JSON body, or `raw`, a `WebhookEvent`. */
	readonly payload: string;
	readonly created_at: string;
}
/** `GET /tasks/:id/hooks` — one page, oldest first. */
export interface HookListResponse {
	readonly hooks: readonly HookAnswer[];
}
/** The `PUT /deployments/:id/notify` body. `url: null` clears the target; a URL needs the signing `secret`. */
export interface NotifySetRequest {
	readonly url: string | null;
	readonly secret?: string;
}
/** `PUT /deployments/:id/notify` — the target now set; `null` when it was cleared. */
export interface NotifySetResponse {
	readonly notify_url: string | null;
}
/** The `POST /secrets` body: store `value` under `name` (create, or overwrite the same name). */
export interface SecretSetRequest {
	readonly name: string;
	readonly value: string;
	/**
	 * Keep the replaced value valid for webhook calls for this many seconds (1 to 604800), so the sender
	 * can move to the new one. Absent: the old value stops at once. Runs and callbacks use the new value.
	 */
	readonly keep_old_sec?: number;
}
/** The `POST /secrets` answer. */
export interface SecretSetResponse {
	readonly name: string;
	readonly stored: true;
	/** Until when webhook calls signed with the old value are accepted; `null` when no old value counts. */
	readonly previous_expires_at: string | null;
	/** True when an older value was still valid and this change ended it. */
	readonly older_value_stopped: boolean;
}
export interface SecretListResponse {
	readonly secrets: readonly SecretGetResponse[];
}
/** `GET /secrets/:name`: the name and its last write time, never the value. */
export interface SecretGetResponse {
	readonly name: string;
	readonly updated_at: string;
	/** Until when webhook calls signed with the value before this one are accepted, or `null`. */
	readonly previous_expires_at: string | null;
}
/** A pending one-time schedule. */
export interface OnceSchedule {
	readonly kind: "once";
	readonly schedule_id: string;
	readonly deployment_id: string | null;
	readonly task_name: string | null;
	readonly fires_at: string | null;
	readonly created_at: string;
}
/**
 * A recurring schedule's state. Only `active` fires. `paused` is the tenant's own pause;
 * `auto_paused` is the platform's, always with a `pause_reason`.
 */
export declare const SCHEDULE_STATUS: {
	readonly ACTIVE: "active";
	readonly PAUSED: "paused";
	readonly AUTO_PAUSED: "auto_paused";
};
export type ScheduleStatus = (typeof SCHEDULE_STATUS)[keyof typeof SCHEDULE_STATUS];
/** What a slot does while a run of the same schedule is still live. */
export declare const SCHEDULE_OVERLAP: {
	readonly SKIP: "skip";
	readonly ALLOW: "allow";
};
export type ScheduleOverlap = (typeof SCHEDULE_OVERLAP)[keyof typeof SCHEDULE_OVERLAP];
interface ScheduleRunFields {
	readonly payload?: unknown;
	readonly preset?: string;
	readonly timeout_sec?: number;
	readonly deadline_sec?: number;
	readonly execution?: unknown;
}
type ScheduleRunSettings = Omit<ScheduleRunFields, "payload">;
interface DeclaredSchedule {
	readonly name: string;
	readonly cron: string;
	readonly timezone: string;
	readonly overlap: ScheduleOverlap;
	readonly run_settings: ScheduleRunSettings;
}
/**
 * `POST /schedules`. `overlap` is a `string`, not `ScheduleOverlap`: a client sends the user's word
 * as given, and the server words the refusal of an unknown one.
 */
export interface ScheduleCreateRequest extends ScheduleRunFields {
	readonly task: string;
	readonly cron: string;
	readonly timezone?: string;
	readonly payload: unknown;
	readonly overlap?: string;
}
/**
 * `PATCH /schedules/:id`: only the fields to change. The task is fixed. `timezone: null` is the
 * default zone; a `null` run field removes it from the template. `status` pauses or resumes.
 */
export interface ScheduleUpdateRequest extends ScheduleRunFields {
	readonly cron?: string;
	readonly timezone?: string | null;
	readonly overlap?: string;
	readonly status?: ScheduleTenantStatus;
}
/** `POST /schedules/preview`. */
export interface SchedulePreviewRequest {
	readonly cron: string;
	readonly timezone?: string;
}
/** A recurring schedule. `next_fire_at` is the slot it fires next while `active`. */
export interface CronSchedule {
	readonly kind: "cron";
	readonly schedule_id: string;
	readonly task_id: string;
	/** The task's name (its slug), for a person; `task_id` stays for machines. */
	readonly task_name: string;
	/** Its name in `task.yaml`; `null`: made by hand. The file owns the content of a named one. */
	readonly name: string | null;
	readonly cron: string;
	readonly timezone: string;
	readonly overlap: ScheduleOverlap;
	/** `paused` is the tenant's pause; `auto_paused` is the platform's, with a `pause_reason`. */
	readonly status: ScheduleStatus;
	readonly pause_reason: string | null;
	readonly pause_detail: string | null;
	readonly next_fire_at: string | null;
	readonly last_fire_at: string | null;
	readonly last_outcome: string | null;
	/** Why it does not run, in plain words: `null` while `active`. The same words as the `schedule.paused` notification. */
	readonly state_text: string | null;
	/** `last_outcome` in plain words, or `null` when no slot was decided yet. */
	readonly last_outcome_text: string | null;
	readonly consecutive_misses: number;
	/** The `key_…` id of the API key that created it. */
	readonly created_by: string;
	readonly created_at: string;
	readonly updated_at: string;
}
export type ScheduleAnswer = OnceSchedule | CronSchedule;
/** `GET /schedules` — the pending one-time schedules (soonest first), then the recurring ones (oldest first). */
export interface ScheduleListResponse {
	readonly schedules: readonly ScheduleAnswer[];
}
/**
 * One recurring schedule: `POST /schedules` (201), `GET` and `PATCH /schedules/:id`. `run_settings`
 * holds only the run fields the tenant gave; an absent one takes the served deployment's value at
 * fire time.
 */
export interface ScheduleDetailResponse extends CronSchedule {
	readonly run_settings: ScheduleRunSettings;
	/**
	 * The next fire times of the expression from now, in UTC ISO-8601. Empty unless `status` is
	 * `active`: a paused schedule fires nothing, and a resume counts its slots from the resume.
	 */
	readonly next_fire_times: readonly string[];
	/**
	 * Lower-case hex sha256 of the stored run payload as compact JSON. It changes only when the
	 * payload changes, so a client that wrote the payload can see an edit made elsewhere without the
	 * payload ever coming back.
	 */
	readonly payload_sha256: string;
}
/** `POST /schedules/preview` — the expression's next fire times from now. */
export interface SchedulePreviewResponse {
	readonly cron: string;
	/** The zone's canonical IANA name. */
	readonly timezone: string;
	readonly next_fire_times: readonly string[];
}
/**
 * A non-null, non-array object: a JSON mapping after `JSON.parse`, and also an `Error`. Pure.
 */
export declare const isRecord: (v: unknown) => v is Record<string, unknown>;
/** Parse JSON text. A text that is not JSON is `{ ok: false }`, never a throw. Pure. */
export declare function parseJsonText(text: string): {
	readonly ok: true;
	readonly value: unknown;
} | {
	readonly ok: false;
};
/** Whether `v` is a bare sha256 digest: exactly 64 lower-case hex characters. Pure. */
export declare const isSha256Hex: (v: unknown) => v is string;
/**
 * Milliseconds to wait before retry `step` (0-based): `min(baseMs * 2^step, maxMs)`, then trimmed by
 * up to 20%, rounded to whole milliseconds.
 * Jitter only trims, so `maxMs` stays a true ceiling, and it applies at the cap too, so peers
 * that all reached the cap do not retry together again. Pure: `rand` is injected and returns
 * a value in `[0, 1)`; the shell passes `Math.random`, a test passes a fixed value.
 */
export declare function jitteredBackoffMs(step: number, baseMs: number, maxMs: number, rand: () => number): number;
/** The request header that carries the signature of a webhook trigger or a callback. */
export declare const HOOK_SIGNATURE_HEADER = "x-ignitify-signature";
/** The scheme prefix of a signature header value: `sha256=<hex>`. */
export declare const HOOK_SIGNATURE_PREFIX = "sha256=";
/** The signed time of a webhook trigger or a callback: Unix seconds. */
export declare const HOOK_TIMESTAMP_HEADER = "x-ignitify-timestamp";
/** The signed delivery id of a webhook trigger or a callback: the dedup key when present. */
export declare const HOOK_DELIVERY_HEADER = "x-ignitify-delivery";
/**
 * How far the signed time may be from the receiver's clock, in either direction. A replay must reuse
 * the signed time and the delivery id, so inside this window a receiver that remembers delivery ids
 * finds it, and outside the window it is refused.
 */
export declare const HOOK_SIGNATURE_TOLERANCE_SEC = 300;
/** The longest delivery id. */
export declare const HOOK_DELIVERY_ID_MAX_CHARS = 200;
/** The string a signature covers. The timestamp is digits and the id has no `.`, so it splits one way only. */
export declare function hookSignedString(timestamp: string, deliveryId: string, body: string): string;
/** A delivery id a sender may sign: allowed characters, within the length. Pure. */
export declare function isDeliveryId(id: string): boolean;
/**
 * Whether a signed time (Unix seconds as text) is within `windowMs` of `nowMs`, in either direction.
 * Anything that is not plain digits is outside. Pure: the caller passes the clock.
 */
export declare function signedTimeWithin(signedSec: string, nowMs: number, windowMs: number): boolean;
declare const CREDIT_HISTORY_KINDS: readonly [
	"purchase",
	"usage",
	"adjustment",
	"refund",
	"chargeback",
	"gift"
];
type CreditHistoryKind = (typeof CREDIT_HISTORY_KINDS)[number];
interface CreditHistory {
	/** `YYYY-MM-DD`, UTC. */
	readonly day: string;
	readonly kind: CreditHistoryKind;
	/** Whole credits, signed: a purchase is positive, usage is negative. */
	readonly credits: number;
	/** Whole credits after this line; below 0 when the workspace owes credits. */
	readonly balance_after_credits: number;
}
/** The longest one long-poll waits, in seconds: the unit of the `wait_sec` query parameter. */
export declare const OBS_LONG_POLL_MAX_SEC: number;
/** How often an open wait checks for new data on the server. */
export declare const OBS_POLL_FLOOR_MS = 2000;
/**
 * `Retry-After` (`RETRY_AFTER_HEADER`) as milliseconds from `nowMs`: delta seconds or an HTTP date;
 * `null` when absent or unreadable, 0 for a date that has passed. The server's own wait, not
 * shortened, for a client that decides itself if it is too long to wait. Pure.
 */
export declare function readRetryAfterMs(value: string | null, nowMs: number): number | null;
/**
 * The query parameters of the tenant read routes. `wait_sec` is whole seconds (at most
 * `OBS_LONG_POLL_MAX_SEC`), suffixed like `timeout_sec`. `status` is the filter of the runs list.
 */
export declare const OBS_QUERY: {
	readonly CURSOR: "cursor";
	readonly WAIT_SEC: "wait_sec";
	readonly FROM_OFFSET: "from_offset";
	readonly STATUS: "status";
	readonly DAYS: "days";
	/** The runs list filter of one schedule (`sch_…`). */
	readonly SCHEDULE_ID: "schedule_id";
};
declare const FAILURE_CLASSES: readonly [
	"task",
	"limit",
	"cancelled",
	"platform"
];
type FailureClass = (typeof FAILURE_CLASSES)[number];
/** A run's end cause as a tenant reads it: the class and one sentence. Never the platform's own code. */
export interface TenantFailure {
	readonly class: FailureClass;
	readonly text: string;
}
type TimelineAttrValue = string | number | boolean | null | TenantFailure;
/**
 * One lifecycle event of a run, a deployment or the account. `run` is absent on a deployment or account
 * event; the run timeline holds run events only.
 */
export interface TimelineEvent {
	/** The event's own id: an event read early in `tail` comes again, with the same id, in `events`. */
	readonly id: string;
	readonly at: string;
	readonly name: string;
	/** The sentence to show for this event, worded by the server (one wording for every client). */
	readonly label: string;
	readonly run?: string;
	readonly deployment?: string;
	readonly vm?: string;
	readonly attrs: Readonly<Record<string, TimelineAttrValue>>;
}
/**
 * One page of a run's timeline. It carries no output position: the output route
 * (`GET /runs/:id/logs?from_offset=`) is the one source of it.
 */
export interface RunTimelineResponse {
	readonly run: RunAnswer;
	readonly events: readonly TimelineEvent[];
	/**
	 * The events after `events` that may still have earlier events landing before them: shown at once
	 * for a live view, never passed by the cursor. Each one comes again in `events` of a later page
	 * (same `id`), and an event that landed late comes there in its place, so a client shows the union
	 * by `id`, ordered by `(at, id)`.
	 */
	readonly tail: readonly TimelineEvent[];
	/**
	 * Send it back as `cursor` to read the events after this page; `null` while no event was read.
	 * It also names the last `tail` event, so a wait ends early only for a newer one.
	 */
	readonly cursor: string | null;
	/**
	 * True once the run's own lifecycle is fully read: the run is terminal, the time its last records
	 * need to land has passed, and this page reached the end. A follower stops on it, never on the run
	 * status alone (the last events land after the status changes). A callback delivery retried after
	 * the end can still appear on a later read.
	 */
	readonly complete: boolean;
}
/**
 * One page of a run's output (`GET /runs/:id/logs?from_offset=`): the text plus the raw byte offset
 * to ask from next. A page holds whole lines, except that a single line longer than the page comes
 * as its head: `truncated` is true and `next_offset` points inside that line.
 */
export interface RunOutputResponse extends RunLogsResponse {
	readonly next_offset: number;
}
interface UsageDay {
	/** `YYYY-MM-DD`, UTC. */
	readonly day: string;
	/** Runs that ended this day, by terminal status. A status that is absent is zero. */
	readonly runs: Readonly<Partial<Record<TerminalRunStatus, number>>>;
	/**
	 * Run duration percentiles of the runs that ended this day, leaving out runs that never started
	 * (they count in `runs`); `null` when no run that started ended this day.
	 */
	readonly duration_ms_p50: number | null;
	readonly duration_ms_p95: number | null;
	/**
	 * The `compute` axis in milliseconds, spread evenly over the time it was measured in. A VM's
	 * compute is written when the VM ends or the month closes, so a VM still running shows none yet,
	 * the same as `GET /usage`.
	 */
	readonly compute_ms: number;
	/**
	 * The `network` axis, the counted direction (bytes out), spread evenly over the time it was
	 * measured in. That time grows as later traffic comes in, so the egress of a past day can still
	 * change.
	 */
	readonly egress_bytes: number;
	/** Whole credits taken this UTC day, by axis; `null` on every day when the workspace has no wallet. */
	readonly credits: {
		readonly run: number;
		readonly build: number;
	} | null;
}
export interface UsageSeriesResponse {
	readonly days: number;
	/**
	 * Whole credits used in the `days` days, runs and builds, rounded once: the rounded days of
	 * `series` need not add up to it. `null` when the workspace has no wallet.
	 */
	readonly credits_used: number | null;
	/**
	 * The credit history, newest first, at most 30 rows, whatever `days` is; `null` when
	 * the workspace has no wallet.
	 */
	readonly credit_history: readonly CreditHistory[] | null;
	/** Oldest first, one entry per day. */
	readonly series: readonly UsageDay[];
}
interface FailingTask {
	readonly task_name: string | null;
	readonly failures: number;
}
export interface FailuresResponse {
	readonly days: number;
	/** Every class is present; zero when none failed that way. */
	readonly by_class: Readonly<Record<FailureClass, number>>;
	/** At most 10 tasks, most failures first. The `cancelled` class is not counted here. */
	readonly top_tasks: readonly FailingTask[];
}
declare const NOTIFICATION_KINDS: readonly [
	"limit.reached",
	"limit.near",
	"runs.failing",
	"callback.failing",
	"schedule.missed",
	"pin.lost",
	"plan.changed",
	"hook.refused",
	"schedule.paused",
	"credit.low",
	"credit.empty",
	"credit.stopped",
	"credit.added"
];
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];
declare const NOTIFICATION_CLASSES: readonly [
	"notification",
	"alert"
];
type NotificationClass = (typeof NOTIFICATION_CLASSES)[number];
declare const NOTIFICATION_SEVERITIES: readonly [
	"info",
	"warning",
	"critical"
];
type NotificationSeverity = (typeof NOTIFICATION_SEVERITIES)[number];
declare const NOTIFICATION_FILTERS: readonly [
	"all",
	"unread",
	"open"
];
export type NotificationFilter = (typeof NOTIFICATION_FILTERS)[number];
/** The query parameters of the list routes. `cursor` is the one spelling of every tenant read. */
export declare const NOTIFICATION_QUERY: {
	readonly FILTER: "filter";
	readonly KIND: "kind";
	readonly CURSOR: "cursor";
	readonly LIMIT: "limit";
};
declare const NOTIFICATION_SUBJECT_TYPES: readonly [
	"run",
	"deployment",
	"schedule"
];
type NotificationSubjectType = (typeof NOTIFICATION_SUBJECT_TYPES)[number];
declare const NOTIFICATION_ALERT_STATES: readonly [
	"open",
	"resolved"
];
type NotificationAlertState = (typeof NOTIFICATION_ALERT_STATES)[number];
interface NotificationSubject {
	readonly type: NotificationSubjectType;
	readonly id: string;
}
declare const NOTIFICATION_ACTION_TYPES: readonly [
	"open-run",
	"failed-runs",
	"usage",
	"billing"
];
type NotificationActionType = (typeof NOTIFICATION_ACTION_TYPES)[number];
type NotificationAction = {
	readonly type: "open-run"; /** The public run id, `run_…`. */
	readonly run_id: string;
} | {
	readonly type: Exclude<NotificationActionType, "open-run">;
};
/**
 * One row as a tenant reads it. `title` and `text` are worded by the server from closed templates
 * at read time, so a wording fix reaches old rows too.
 */
export interface Notification {
	/** The public id, `ntf_…`. */
	readonly id: string;
	readonly kind: NotificationKind;
	readonly class: NotificationClass;
	readonly severity: NotificationSeverity;
	readonly title: string;
	readonly text: string;
	readonly subject: NotificationSubject | null;
	/** How many times the fact happened. A repeat moves the row to the top and keeps its read state. */
	readonly occurrences: number;
	readonly created_at: string;
	readonly last_at: string;
	readonly read: boolean;
	/** `null` for a notification. */
	readonly state: NotificationAlertState | null;
	readonly resolved_at: string | null;
	/** What to do next, the main action first. Empty when there is nothing to do. */
	readonly actions: readonly NotificationAction[];
}
/** One page of the list, newest `last_at` first. */
export interface NotificationsResponse {
	readonly items: readonly Notification[];
	/** Send it back as `cursor` for the older rows; `null` on the last page. */
	readonly next_cursor: string | null;
	/** When the list was read. "Mark all read" sends it back, so a row that came later stays unread. */
	readonly as_of: string;
}
/** One output answer, placed against the offset that was asked for. */
export type OutputPage = {
	readonly kind: "page";
	readonly bytes: string;
	readonly nextOffset: number;
	readonly full: boolean;
}
/** The answer has no usable `next_offset`. */
 | {
	readonly kind: "no-cursor";
};
/** What the output follower does after a page. */
export type OutputStep = "read-now" | "wait" | "stop";
/**
 * Place an output answer read from `fromOffset`. An offset that is missing, goes back, or stays put
 * while bytes came is an answer from the top: `no-cursor`. `full` (the page hit its size, more is
 * ready) is true only when the offset moved, so a full page can never loop on one offset.
 */
export declare function placeOutputPage(fromOffset: number, reply: {
	readonly bytes?: unknown;
	readonly truncated?: unknown;
	readonly next_offset?: unknown;
}): OutputPage;
/**
 * The next step of the output follower. A full page is read on at once. It stops on an empty page
 * read at least `idleMs` after it first saw the run ended (`endedAt`), so output written just before
 * the end has time to become readable.
 */
export declare function decideOutputStep(page: {
	readonly bytes: string;
	readonly full: boolean;
}, endedAt: number | null, readAt: number, idleMs: number): OutputStep;
/** The cursor to send next: the page's own, or the one already held when the page read nothing. */
export declare const nextCursor: (held: string | null, reply: Pick<RunTimelineResponse, "cursor">) => string | null;
/**
 * Is a timeline read done? Following: only when the server says the run's timeline is `complete`
 * (the run ended and no late event can still arrive). Not following: when the cursor did not move.
 * A short page is not the end: a page can hold fewer events than the page size while more follow.
 */
export declare function timelineDone(reply: Pick<RunTimelineResponse, "complete" | "cursor">, follow: boolean, held: string | null): boolean;
/**
 * The events of a page to print, given the ids of tail events already printed and not yet seen
 * settled. A tail event prints at once; when it comes again settled it is not printed twice, and
 * its id is dropped, so the set holds at most one tail. A settled event that was never in a tail
 * (it landed late) prints when it comes. Pure.
 */
export declare function eventsToPrint(page: Pick<RunTimelineResponse, "events" | "tail">, printedTail: ReadonlySet<string>): {
	readonly print: readonly TimelineEvent[];
	readonly printedTail: ReadonlySet<string>;
};
/** Why a key must not go to `url`: it does not parse, or it is not https and not loopback http. */
export type KeyUrlRefusal = "not-url" | "insecure";
/** Why a client must not send a key to `url`, or `null` when it may. Each client maps the code to its own words. Pure. */
export declare function keyUrlRefusal(url: string): KeyUrlRefusal | null;
/**
 * PURE. The cursor of the next page: the `idKey` field of the last row, or `undefined` when this
 * page is the last (fewer rows than `pageSize`, the page size the server used).
 */
export declare function nextPageCursor(rows: readonly object[], pageSize: number, idKey?: string): string | undefined;
/** One page of a list that names its next page: `null` on the last one. */
export interface CursorPage {
	readonly next_cursor: string | null;
}
/**
 * Every page of a list, in order. `read` gets the cursor to go on from (`undefined`: the first page).
 * The next page is read only when the caller asks for it, so one page is in memory at a time.
 *
 * Only a `null` cursor ends the list. An answer with no cursor, or with the cursor just used, is
 * thrown: taken as the end, it would pass for a whole list.
 */
export declare function readPages<P extends CursorPage>(read: (cursor: string | undefined) => Promise<P>): AsyncGenerator<P>;
/** Options for a single request. The body is `body` or `bodyText`, never both. */
export interface RequestOptions {
	readonly method?: string;
	readonly headers?: Record<string, string>;
	/** Undefined → no body; FormData → sent verbatim; anything else → JSON.stringify. */
	readonly body?: unknown;
	/** A body that is text already: sent as it is, so each try of one call can send the same bytes. */
	readonly bodyText?: string;
	readonly fetchImpl?: typeof fetch;
	/** Receives the server's `X-Correlation-Id` (the authoritative trace id) from the
	 *  response, so a caller can adopt/print it. Called even on a non-2xx response. */
	readonly onCorrelationId?: (id: string | null) => void;
	/** Receives the response headers. Called even on a non-2xx response. */
	readonly onHeaders?: (headers: Headers) => void;
	/** Give up after this long, body read included (default `DEFAULT_REQUEST_TIMEOUT_MS`). */
	readonly timeoutMs?: number;
	/** Stops the request; its own abort reason is thrown, as it is. */
	readonly signal?: AbortSignal;
	/** How `fetch` treats a redirect. With `manual`, a 3xx answer is an `HttpError`. */
	readonly redirect?: "follow" | "manual" | "error";
}
/**
 * The deadline of one request when the caller names none. Without one, a server that never answers
 * hangs its caller, and each poll of a wait, for ever.
 */
export declare const DEFAULT_REQUEST_TIMEOUT_MS = 120000;
/**
 * A non-2xx answer. Branch on `status` (and the parsed `body`), never on the message text.
 * `traceId` is the server's `X-Correlation-Id` of THIS response (null when it sent none), so a
 * caller that prints it names the failed request, never an earlier one. `headers` are that
 * response's headers (null when the error was not built from a response).
 */
export declare class HttpError extends Error {
	readonly status: number;
	readonly body: string;
	readonly traceId: string | null;
	readonly headers: Headers | null;
	constructor(status: number, body: string, statusText: string, traceId?: string | null, headers?: Headers | null);
}
/** No answer within the request's time limit. The `cause` is the `TimeoutError` of the abort. */
export declare class RequestTimeoutError extends Error {
}
/**
 * The status and JSON object body of a non-2xx answer, or `null` when `e` is not an `HttpError`
 * or its body is not a JSON object (empty, not JSON, an array, `null`). Reads `e.body`, never the
 * message text, so a change to the message cannot turn an explanation off. Pure.
 */
export declare function httpErrorJson(e: unknown): {
	readonly status: number;
	readonly body: Record<string, unknown>;
} | null;
/**
 * Build a `?a=1&b=2` query suffix from a param map, dropping undefined/empty
 * values (an empty filter is meaningless — never send it). Returns '' when no
 * param survives, so it appends cleanly: `${path}${buildQuery(params)}`.
 */
export declare function buildQuery(params: Record<string, string | undefined>): string;
/**
 * Perform one HTTP request and parse the JSON result. Method-generic so a DELETE
 * with an audit header is the same call as a POST — no per-verb copy.
 */
export declare function request(url: string, opts?: RequestOptions): Promise<unknown>;
/** Time as an effect: injected so every poll branch is testable with no real clock. */
export interface PollClock {
	readonly sleep: (ms: number) => Promise<void>;
	readonly now: () => number;
}
/** The real clock: the default of each wait loop, stated once. */
export declare const REAL_CLOCK: PollClock;
/** The one action every poll decision shares: not done yet, ask again after `delayMs`. */
export interface PollWait {
	readonly kind: "wait";
	readonly delayMs: number;
}
/** Backoff shape: the first wait, doubled each round, never above `MAX_MS`. */
export interface PollCadence {
	readonly BASE_MS: number;
	readonly MAX_MS: number;
}
/** A cadence and the longest time the wait may last. */
export interface PollBudget extends PollCadence {
	readonly TIMEOUT_MS: number;
}
/** When a wait gives up on a server that fails: BOTH this many failures in a row AND this long since the first of them. */
export interface PollGrace {
	readonly MIN_TRIES: number;
	readonly GRACE_MS: number;
}
/** A wait that gave up on the server: a fatal fetch error, or transient ones past the grace. */
export interface PollLost {
	readonly kind: "lost";
	readonly error: unknown;
}
/**
 * What a wait loop does after a failed fetch: ask again after `delayMs`, or give up. `counted:
 * false` keeps the failure out of the give-up count (a refusal the next fetch avoids by itself).
 */
export type PollRetry = {
	readonly kind: "retry";
	readonly delayMs: number;
	readonly counted: boolean;
} | {
	readonly kind: "give-up";
};
/**
 * How a wait loop meets a failed fetch: the shared rule (`decidePollError`) with a fixed sleep,
 * or a decision of its own. Exactly one of the two, so neither is ever set and ignored.
 */
export type PollErrorRule = {
	/** The sleep before a failed fetch is asked again: the cadence's `MAX_MS`. */
	readonly retryDelayMs: number;
	readonly grace: PollGrace;
	readonly decideError?: never;
} | {
	/** Pure: what to do after a failed fetch, e.g. paced by the answer's `Retry-After`. */
	readonly decideError: (error: unknown, failuresInARow: number, failingForMs: number) => PollRetry;
	readonly retryDelayMs?: never;
	readonly grace?: never;
};
/** One wait loop: a pure decision plus the effects it needs. */
export type PollLoop<V, A extends {
	readonly kind: string;
}> = PollErrorRule & {
	readonly fetch: () => Promise<V>;
	/** A failed fetch that WILL be asked again after `delayMs` — for a progress hint. */
	readonly onRetry?: (error: unknown, delayMs: number) => void;
	/** Pure: the next action for this answer, after `elapsedMs`, on round `attempt`. */
	readonly decide: (view: V, elapsedMs: number, attempt: number) => A | PollWait;
	/** Every answer, before the decision — for a progress line that follows a status. */
	readonly onView?: (view: V) => void;
	/** Only when the loop is about to SLEEP — an answer that is already final announces nothing. */
	readonly onWait?: (view: V, attempt: number) => void;
	readonly clock?: Partial<PollClock>;
};
/** Did the loop give up on the server (`pollUntil`'s `lost` end) rather than reach a decision? */
export declare const isLost: (end: object) => end is PollLost;
/** Exponential backoff, capped. Pure. */
export declare function backoffDelayMs(attempt: number, cadence: PollCadence): number;
/**
 * Can a failed call be asked again? Pure. The one transient rule of a client. Transient: what a
 * short network or server blip produces — HTTP 408, 429 (a rate limit), 5xx (a server restart), the
 * request deadline (`request()` puts a `TimeoutError` on the `cause`), and the `TypeError` `fetch`
 * throws for a refused connection, DNS or a reset. Anything else (401, 403, 404, a body that is not
 * JSON) is fatal: asking again cannot change the answer.
 */
export declare function isTransientError(e: unknown): boolean;
/**
 * Retry a failed poll, or give up. Pure. Gives up at once on a fatal error; on a transient one
 * only when BOTH hold: `MIN_TRIES` failures in a row, and failures for `GRACE_MS` since the first
 * of them. A count alone is wrong for a fast cadence (3 tries in 3 s) and for a slow one (3
 * request timeouts are 6 min).
 */
export declare function decidePollError(e: unknown, failuresInARow: number, failingForMs: number, grace: PollGrace): "retry" | "give-up";
/**
 * Ask until the decision is anything but `wait`. Returns that action and the last answer, or
 * `{ kind: 'lost', error }` when a failed fetch is not retried (`decidePollError`). It does not
 * throw for a fetch error: the caller decides what a lost server means. A success resets the
 * error count; `attempt` counts answers, so a retry does not stretch the backoff.
 */
export declare function pollUntil<V, A extends {
	readonly kind: string;
}>(loop: PollLoop<V, A>): Promise<{
	action: Exclude<A | PollWait, PollWait>;
	view: V;
} | PollLost>;
/** What a run poll decides next. */
export type RunPollAction = PollWait | {
	readonly kind: "settled";
	readonly status: string;
} | {
	readonly kind: "timeout";
	readonly status: string;
};
/**
 * The next action of a wait on a run. Pure.
 *
 * TERMINAL IS THE ENUMERATED SET, NOT "ANYTHING BUT PENDING/RUNNING". A status this client does not
 * know yet keeps the wait going: for a RUN, giving up early on an unknown in-flight status reports a
 * live run as finished. The budget bounds the wait instead. (`decidePoll` makes the opposite choice
 * for a deployment, where an unknown status is final — different subjects, different safe side.)
 */
export declare function decideRunPoll(status: string, elapsedMs: number, attempt: number, budget: PollBudget): RunPollAction;
/** What a deployment poll decides next. A closed union — the compiler forces a branch. */
export type PollAction = PollWait | {
	readonly kind: "ready";
} | {
	readonly kind: "failed";
	readonly reason: string;
} | {
	readonly kind: "timeout";
};
/** What a deployment poll reads of an answer. */
export interface PolledDeployment {
	readonly status: string;
	readonly failure_reason?: string | null;
}
/**
 * The next action of a wait on a build. Pure — `elapsedMs` and `attempt` are parameters, not a
 * clock read, which is what lets the timeout branch be tested in a microsecond.
 *
 * An UNRECOGNISED status (one a future server adds) stops the poll rather than waiting for it to
 * become READY. Treating an unknown status as "keep waiting" would hang the wait for its full
 * budget on a deployment that is already in its final state.
 */
export declare function decidePoll({ status, failure_reason }: PolledDeployment, elapsedMs: number, attempt: number, budget: PollBudget): PollAction;

export {};
