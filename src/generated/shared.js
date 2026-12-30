// Generated from the source of the Ignitify platform. Do not edit: the next export replaces this file.
var DOT_SEGMENTS = /* @__PURE__ */ new Set([".", ".."]);
function fill(pattern, ...params) {
  let i = 0;
  const out = pattern.replace(/:[A-Za-z_][A-Za-z0-9_]*/g, () => {
    const v = params[i++];
    if (v === void 0) {
      throw new Error(`route ${pattern}: parameter ${i} is missing`);
    }
    if (DOT_SEGMENTS.has(String(v))) {
      throw new Error(`route ${pattern}: parameter ${i} is a dot segment (${String(v)})`);
    }
    return encodeURIComponent(String(v));
  });
  if (i !== params.length) {
    throw new Error(`route ${pattern}: takes ${i} parameter(s), given ${params.length}`);
  }
  return out;
}
var TENANT_ROUTES = { TASKS: "/tasks", TASK_BY_ID: "/tasks/:id", TASK_DELETION_PREVIEW: "/tasks/:id/deletion-preview", DEPLOYMENTS: "/deployments", DEPLOYMENT_BY_ID: "/deployments/:id", RUNS: "/runs", RUN_BY_ID: "/runs/:id", RUN_CANCEL: "/runs/:id/cancel", WHOAMI: "/whoami", PACKAGE_ADVICE: "/packages/advice", VMS: "/vms", VM_BY_ID: "/vms/:id", HOOKS: "/hooks", TRIGGER: "/hooks/trigger", TRIGGER_HOOK: "/hooks/trigger/:hookId", SECRETS: "/secrets", SECRET_BY_NAME: "/secrets/:name", SCHEDULES: "/schedules", SCHEDULE_PREVIEW: "/schedules/preview", SCHEDULE_BY_ID: "/schedules/:id", USAGE: "/usage", USAGE_LINES: "/usage/lines", USAGE_SERIES: "/usage/series", RUN_LOGS: "/runs/:id/logs", RUN_TIMELINE: "/runs/:id/timeline", RUN_FAILURES: "/runs/failures", DEPLOYMENT_LOGS: "/deployments/:id/logs", TASK_HOOKS: "/tasks/:id/hooks", TASK_CURRENT_DEPLOYMENT: "/tasks/:id/deployments/current", DEPLOYMENT_NOTIFY: "/deployments/:id/notify", HOOK_BY_ID: "/hooks/:id", READYZ: "/readyz", LIVEZ: "/livez", AUTH_DEVICE: "/auth/device", AUTH_DEVICE_TOKEN: "/auth/device/token", AUTH_KEY: "/auth/key", NOTIFICATIONS: "/notifications", USERS: "/users", USER_BY_ID: "/users/:id", GROUPS: "/groups", GROUP_BY_ID: "/groups/:id", GROUP_PERMISSION: "/groups/:id/permissions/:permission", GROUP_USER: "/groups/:id/users/:user", KEYS: "/keys", KEY_BY_ID: "/keys/:id" };
var TENANT_PATHS = { TASKS: TENANT_ROUTES.TASKS, TASK_BY_ID: (id) => fill(TENANT_ROUTES.TASK_BY_ID, id), TASK_DELETION_PREVIEW: (id) => fill(TENANT_ROUTES.TASK_DELETION_PREVIEW, id), DEPLOYMENTS: TENANT_ROUTES.DEPLOYMENTS, DEPLOYMENT_BY_ID: (id) => fill(TENANT_ROUTES.DEPLOYMENT_BY_ID, id), DEPLOYMENT_LOGS: (id) => fill(TENANT_ROUTES.DEPLOYMENT_LOGS, id), RUNS: TENANT_ROUTES.RUNS, RUN_BY_ID: (id) => fill(TENANT_ROUTES.RUN_BY_ID, id), RUN_CANCEL: (id) => fill(TENANT_ROUTES.RUN_CANCEL, id), RUN_LOGS: (id) => fill(TENANT_ROUTES.RUN_LOGS, id), RUN_TIMELINE: (id) => fill(TENANT_ROUTES.RUN_TIMELINE, id), RUN_FAILURES: TENANT_ROUTES.RUN_FAILURES, WHOAMI: TENANT_ROUTES.WHOAMI, PACKAGE_ADVICE: TENANT_ROUTES.PACKAGE_ADVICE, VMS: TENANT_ROUTES.VMS, VM_BY_ID: (id) => fill(TENANT_ROUTES.VM_BY_ID, id), HOOKS: TENANT_ROUTES.HOOKS, TRIGGER: TENANT_ROUTES.TRIGGER, TRIGGER_HOOK: (hookId) => fill(TENANT_ROUTES.TRIGGER_HOOK, hookId), SECRETS: TENANT_ROUTES.SECRETS, SECRET_BY_NAME: (name) => fill(TENANT_ROUTES.SECRET_BY_NAME, name), SCHEDULES: TENANT_ROUTES.SCHEDULES, SCHEDULE_PREVIEW: TENANT_ROUTES.SCHEDULE_PREVIEW, SCHEDULE_BY_ID: (id) => fill(TENANT_ROUTES.SCHEDULE_BY_ID, id), USAGE: TENANT_ROUTES.USAGE, USAGE_LINES: TENANT_ROUTES.USAGE_LINES, USAGE_SERIES: TENANT_ROUTES.USAGE_SERIES, TASK_HOOKS: (id) => fill(TENANT_ROUTES.TASK_HOOKS, id), TASK_CURRENT_DEPLOYMENT: (id) => fill(TENANT_ROUTES.TASK_CURRENT_DEPLOYMENT, id), DEPLOYMENT_NOTIFY: (id) => fill(TENANT_ROUTES.DEPLOYMENT_NOTIFY, id), HOOK_BY_ID: (id) => fill(TENANT_ROUTES.HOOK_BY_ID, id), READYZ: TENANT_ROUTES.READYZ, LIVEZ: TENANT_ROUTES.LIVEZ, AUTH_DEVICE: TENANT_ROUTES.AUTH_DEVICE, AUTH_DEVICE_TOKEN: TENANT_ROUTES.AUTH_DEVICE_TOKEN, AUTH_KEY: TENANT_ROUTES.AUTH_KEY, NOTIFICATIONS: TENANT_ROUTES.NOTIFICATIONS, USERS: TENANT_ROUTES.USERS, USER_BY_ID: (name) => fill(TENANT_ROUTES.USER_BY_ID, name), GROUPS: TENANT_ROUTES.GROUPS, GROUP_BY_ID: (name) => fill(TENANT_ROUTES.GROUP_BY_ID, name), GROUP_PERMISSION: (name, permission) => fill(TENANT_ROUTES.GROUP_PERMISSION, name, permission), GROUP_USER: (name, user) => fill(TENANT_ROUTES.GROUP_USER, name, user), KEYS: TENANT_ROUTES.KEYS, KEY_BY_ID: (id) => fill(TENANT_ROUTES.KEY_BY_ID, id) };
var RETRY_AFTER_HEADER = "Retry-After";
var IDEMPOTENCY_KEY_HEADER = "Idempotency-Key";
var IDEMPOTENT_REPLAYED_HEADER = "Idempotent-Replayed";
var IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._:-]{8,255}$/;
function isValidIdempotencyKey(key) {
  return IDEMPOTENCY_KEY_PATTERN.test(key);
}
var IF_NONE_MATCH_HEADER = "If-None-Match";
var IF_NONE_MATCH_ANY = "*";
var RUN_STATUSES = ["PENDING", "PROVISIONING", "RUNNING", "COMPLETED", "FAILED", "CANCELLED", "RETRYING"];
var RUN_STATUS = { PENDING: "PENDING", PROVISIONING: "PROVISIONING", RUNNING: "RUNNING", COMPLETED: "COMPLETED", FAILED: "FAILED", CANCELLED: "CANCELLED", RETRYING: "RETRYING" };
var TERMINAL_RUN_STATUSES = ["COMPLETED", "FAILED", "CANCELLED"];
function isTerminalRunStatus(status) {
  return TERMINAL_RUN_STATUSES.includes(status);
}
var ACTIVE_RUN_STATUSES = RUN_STATUSES.filter((s) => !isTerminalRunStatus(s));
var DEPLOYMENT_STATUS = { BUILDING: "BUILDING", READY: "READY", FAILED: "FAILED", ARCHIVED: "ARCHIVED" };
var CREDIT_MICRO_DIGITS = 6;
var CREDIT_MICROS_PER_CREDIT = 10 ** CREDIT_MICRO_DIGITS;
var NOTIFY_SECRET_MIN_LENGTH = 32;
var SECRET_KEEP_OLD_MAX_SEC = 7 * 24 * 60 * 60;
var PAGE_LIMIT_DEFAULT = 50;
var PAGE_LIMIT_MAX = 100;
function effectivePageLimit(raw, maxLimit = PAGE_LIMIT_MAX) {
  const n = Number(raw ?? PAGE_LIMIT_DEFAULT);
  return Number.isFinite(n) && n >= 1 ? Math.min(Math.floor(n), maxLimit) : PAGE_LIMIT_DEFAULT;
}
var WEBHOOK_PROVIDERS = ["stripe", "github", "shopify", "linear", "vercel", "sentry", "cal-com", "calendly"];
var WEBHOOK_VERIFY = { IGNITIFY: "ignitify", STANDARD: "standard-webhooks", TOKEN: "token", TASK: "task" };
var WEBHOOK_VERIFY_VALUES = [...Object.values(WEBHOOK_VERIFY), ...WEBHOOK_PROVIDERS];
var WEBHOOK_PAYLOAD = { JSON: "json", RAW: "raw" };
var MINOR_DIGITS = 2;
var MINOR_PER_MAJOR = 10 ** MINOR_DIGITS;
var RUN_CANCEL_CAUSE = { CREDIT_EXHAUSTED: "credit-exhausted" };
var RUN_WAIT_REASON = { FREE_PLAN_FULL: "free-plan-full", DEPLOYMENT_BUSY: "deployment-busy", CAPACITY: "capacity" };
var STOP_QUERY = { FORCE: "force", GRACE_MS: "grace_ms", TRUE: "true" };
var SCHEDULE_STATUS = { ACTIVE: "active", PAUSED: "paused", AUTO_PAUSED: "auto_paused" };
var SCHEDULE_OVERLAP = { SKIP: "skip", ALLOW: "allow" };
var TASK_CONFIG_SCHEMA_VERSION = 1;
var RUN_CONCURRENCY_LIMIT_MAX = 1e3;
var RUNTIME_REGISTRY = Object.freeze({ node: Object.freeze({ entryFile: "index.ts", depManifest: "package.json", lockfile: "package-lock.json", wireRuntime: "node22", status: "live" }), python: Object.freeze({ entryFile: "main.py", depManifest: "requirements.txt", lockfile: "requirements.txt", wireRuntime: "python3.11", status: "live" }), go: Object.freeze({ entryFile: "main.go", depManifest: "go.mod", lockfile: "go.sum", wireRuntime: "go", status: "live" }), rust: Object.freeze({ entryFile: "src/main.rs", depManifest: "Cargo.toml", lockfile: "Cargo.lock", wireRuntime: "rust", status: "live" }) });
var RUNTIME_IDS = Object.keys(RUNTIME_REGISTRY);
var LIVE_RUNTIME_IDS = RUNTIME_IDS.filter((id) => RUNTIME_REGISTRY[id].status === "live");
var TASK_CONFIG_AJV_OPTIONS = Object.freeze({ allErrors: true, strict: true, useDefaults: false });
var TASK_CONFIG_SCHEMA = Object.freeze({ $schema: "https://json-schema.org/draft/2020-12/schema", $id: "https://ignitify.dev/schemas/task-config/v1.json", title: "Ignitify task configuration", type: "object", required: ["schema_version", "slug", "runtime"], additionalProperties: false, properties: { schema_version: { const: TASK_CONFIG_SCHEMA_VERSION }, slug: { type: "string", minLength: 1 }, runtime: { enum: [...RUNTIME_IDS] }, entry: { type: "string", minLength: 1 }, execution: { type: "object" }, secrets: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true }, run: { type: "object", additionalProperties: false, properties: { payload: { type: "object" }, preset: { type: "string", minLength: 1 }, timeout_sec: { type: "integer", exclusiveMinimum: 0 }, deadline_sec: { type: "integer", exclusiveMinimum: 0 }, concurrency: { type: "object", required: ["limit"], additionalProperties: false, properties: { limit: { type: "integer", minimum: 1, maximum: RUN_CONCURRENCY_LIMIT_MAX } } } } }, schedules: { type: "array", items: { type: "object", required: ["name", "cron"], additionalProperties: false, properties: { name: { type: "string" }, cron: { type: "string", minLength: 1 }, timezone: { type: "string", minLength: 1 }, overlap: { enum: Object.values(SCHEDULE_OVERLAP) }, payload: {}, preset: { type: "string", minLength: 1 }, timeout_sec: { type: "integer", exclusiveMinimum: 0 }, deadline_sec: { type: "integer", exclusiveMinimum: 0 }, execution: { type: "object" } } } }, on_finish: { type: "object", required: ["url", "secret"], additionalProperties: false, properties: { url: { type: "string" }, secret: { type: "string" } } }, webhook: { type: "object", additionalProperties: false, properties: { verify: { enum: WEBHOOK_VERIFY_VALUES }, secret: { type: "string" }, header: { type: "string" }, payload: { enum: Object.values(WEBHOOK_PAYLOAD) } } }, build: { type: "object", additionalProperties: false, properties: { allowed_hosts: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true }, ship: { type: "array", items: { type: "string", minLength: 1 }, uniqueItems: true }, system_packages: { type: "array", items: { type: "string", minLength: 1 } } } } } });
var BUILD_REFUSAL_STAGES = ["read", "fetch", "build", "smoke"];
var BUILD_STAGES = ["done", ...BUILD_REFUSAL_STAGES, "builder", "image", "cap"];
var isRecord = (v) => typeof v === "object" && v !== null && !Array.isArray(v);
function parseJsonText(text) {
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false };
  }
}
var SHA256_HEX = /^[0-9a-f]{64}$/;
var isSha256Hex = (v) => typeof v === "string" && SHA256_HEX.test(v);
var RUN_ONLY_CONFIG_KEYS = Object.freeze(["execution", "secrets", "run", "schedules", "on_finish", "webhook"]);
var CONFIG_KEY_TEXT_MAX_BYTES = 64 * 1024;
var UPLOAD_MAX_BYTES = 64 * 1024 * 1024;
var SOURCE_EXCLUDED_DIRS = Object.freeze([".git", ".ignitify", "node_modules", "__pycache__", ".venv", "venv", ".mypy_cache", ".pytest_cache"]);
var SOURCE_EXCLUDED_ROOT_DIRS = Object.freeze(["target", "dist"]);
var SOURCE_EXCLUDED_FILE_PREFIXES = Object.freeze([".env"]);
var CREDENTIAL_KEYS = Object.freeze({ ".npmrc": /^(?![ \t]*[#;])[^=\n]*_(?:authToken|auth|password)[ \t]*=[ \t]*(?!\$\{\w+\}[ \t]*$)\S/m, ".yarnrc.yml": /^[ \t]*npmAuth(?:Token|Ident)[ \t]*:[ \t]*(?!["']?\$\{\w+\}["']?[ \t]*$)\S/m });
var CREDENTIAL_CHECKED_FILES = Object.freeze(Object.keys(CREDENTIAL_KEYS));
var API_ERROR = { BAD_REQUEST: "bad-request", INVALID_JSON: "invalid-json", NOT_MULTIPART: "not-multipart", INVALID_NAME: "invalid-name", IDEMPOTENCY_KEY_INVALID: "idempotency-key-invalid", INVALID_CURSOR: "invalid-cursor", INVALID_TIMELINE_CURSOR: "invalid-timeline-cursor", INVALID_DAYS: "invalid-days", INVALID_WAIT: "invalid-wait", INVALID_FILTER: "invalid-filter", INVALID_KIND: "invalid-kind", INVALID_LIMIT: "invalid-limit", KEY_MISSING: "key-missing", KEY_INVALID: "key-invalid", KEY_EXPIRED: "key-expired", SIGNED_OUT: "signed-out", INVALID_SIGNATURE: "invalid-signature", TENANT_DISABLED: "tenant-disabled", NO_TIER_GRANT: "no-tier-grant", CAPABILITY_DENIED: "capability-denied", CEILING_EXCEEDED: "ceiling-exceeded", DEVICE_LOGIN_DENIED: "device-login-denied", CROSS_SITE: "cross-site", CSRF: "csrf", ACCOUNT_DISABLED: "account-disabled", NO_WORKSPACE: "no-workspace", ROUTE_NOT_FOUND: "route-not-found", TASK_NOT_FOUND: "task-not-found", DEPLOYMENT_NOT_FOUND: "deployment-not-found", RUN_NOT_FOUND: "run-not-found", VM_NOT_FOUND: "vm-not-found", KEY_NOT_FOUND: "key-not-found", SECRET_NOT_FOUND: "secret-not-found", HOOK_NOT_FOUND: "hook-not-found", SCHEDULE_NOT_FOUND: "schedule-not-found", DEVICE_CODE_UNKNOWN: "device-code-unknown", TASK_SLUG_TAKEN: "task-slug-taken", IDEMPOTENCY_IN_PROGRESS: "idempotency-in-progress", DEPLOYMENT_NOT_BOOTABLE: "deployment-not-bootable", NO_READY_DEPLOYMENT: "no-ready-deployment", BIDIRECTIONAL_BUSY: "bidirectional-busy", RUN_ALREADY_TERMINAL: "run-already-terminal", FORCE_REQUIRED: "force-required", RUN_NEVER_RAN: "run-never-ran", NO_BUILD_CONSOLE: "no-build-console", DEPLOYMENT_RACE: "deployment-race", MANAGED_BY_TASK_YAML: "managed-by-task-yaml", DEVICE_CODE_EXPIRED: "device-code-expired", HOST_GONE: "host-gone", NO_FILE: "no-file", SECRET_EXISTS: "secret-exists", BODY_TOO_LARGE: "body-too-large", UPLOAD_TOO_LARGE: "upload-too-large", SECRET_TOO_LARGE: "secret-too-large", PAYLOAD_TOO_LARGE: "payload-too-large", UNSUPPORTED_MEDIA_TYPE: "unsupported-media-type", HEADERS_TOO_LARGE: "headers-too-large", IDEMPOTENCY_KEY_REUSED: "idempotency-key-reused", DELIVERY_ID_REUSED: "delivery-id-reused", RATE_LIMITED: "rate-limited", AUTH_THROTTLED: "auth-throttled", DEVICE_START_LIMITED: "device-start-limited", WAIT_REFUSED: "wait-refused", SLOW_DOWN: "slow-down", ACCOUNT_LIMIT: "account-limit", INTERNAL_ERROR: "internal-error", AGENT_OUTDATED_CURSOR: "agent-outdated-cursor", HOST_LOG_UNREADABLE: "host-log-unreadable", VAULT_DISABLED: "vault-disabled", HOOK_SECRET_UNAVAILABLE: "hook-secret-unavailable", DEVICE_LOGIN_UNAVAILABLE: "device-login-unavailable", OBS_UNAVAILABLE: "obs-unavailable", CONFIG_DRIFT: "config-drift", BILLING_UNAVAILABLE: "billing-unavailable", DEPLOY_BUSY: "deploy-busy", ADMISSION_BUSY: "admission-busy" };
var REFUSAL_REASON = { TASK_QUOTA: "task-quota", DEPLOYMENT_QUOTA: "deployment-quota", IMAGE_STORE_QUOTA: "image-store-quota", SECRET_QUOTA: "secret-quota", WEBHOOK_QUOTA: "webhook-quota", SCHEDULE_QUOTA: "schedule-quota", API_KEY_QUOTA: "api-key-quota", CONCURRENT_RUN_QUOTA: "concurrent-run-quota", RUN_UNIT_QUOTA: "run-unit-quota", TASK_CONCURRENCY_LIMIT: "task-concurrency-limit", RUN_RATE_QUOTA: "run-rate-quota", DEPLOYMENT_RATE_QUOTA: "deployment-rate-quota", MONTHLY_EGRESS_QUOTA: "monthly-egress-quota", MONTHLY_COMPUTE_QUOTA: "monthly-compute-quota", PINNED_TENANT_CAP: "pinned-tenant-cap", PINNED_HOST_CAPACITY: "pinned-host-capacity", SCHEDULE_BACKLOG_CAP: "schedule-backlog-cap", CREDIT_EXHAUSTED: "credit-exhausted", NO_CREDIT_YET: "no-credit-yet" };
var MAX_EXPONENT = 32;
function cappedExponentialMs(step, baseMs, maxMs) {
  const n = Number.isNaN(step) ? 0 : Math.min(Math.max(0, Math.floor(step)), MAX_EXPONENT);
  return Math.min(baseMs * 2 ** n, maxMs);
}
var BACKOFF_JITTER = 0.2;
function jitteredBackoffMs(step, baseMs, maxMs, rand) {
  return Math.round(cappedExponentialMs(step, baseMs, maxMs) * (1 - BACKOFF_JITTER * rand()));
}
var MS_PER_SECOND = 1e3;
var SECONDS_PER_MINUTE = 60;
var MS_PER_MINUTE = SECONDS_PER_MINUTE * MS_PER_SECOND;
var MS_PER_HOUR = 60 * MS_PER_MINUTE;
var MS_PER_DAY = 24 * MS_PER_HOUR;
var SECONDS_PER_HOUR = MS_PER_HOUR / MS_PER_SECOND;
var SECONDS_PER_DAY = MS_PER_DAY / MS_PER_SECOND;
var BYTES_PER_KIB = 1024;
var BYTES_PER_MIB = 1024 * BYTES_PER_KIB;
var HOOK_SIGNATURE_HEADER = "x-ignitify-signature";
var HOOK_SIGNATURE_PREFIX = "sha256=";
var HOOK_TIMESTAMP_HEADER = "x-ignitify-timestamp";
var HOOK_DELIVERY_HEADER = "x-ignitify-delivery";
var HOOK_SIGNATURE_TOLERANCE_SEC = 300;
var HOOK_DELIVERY_ID_MAX_CHARS = 200;
var HOOK_DELIVERY_ID_CHARS = /^[\x21-\x2D\x2F-\x7E]+$/;
var UNIX_SECONDS = /^\d{1,12}$/;
function hookSignedString(timestamp, deliveryId, body) {
  return `${timestamp}.${deliveryId}.${body}`;
}
function isDeliveryId(id) {
  return id.length <= HOOK_DELIVERY_ID_MAX_CHARS && HOOK_DELIVERY_ID_CHARS.test(id);
}
function signedTimeWithin(signedSec, nowMs, windowMs) {
  return UNIX_SECONDS.test(signedSec) && Math.abs(nowMs - Number(signedSec) * MS_PER_SECOND) <= windowMs;
}
var CLI_CREDENTIALS = { DIR_NAME: "ignitify", FILE_NAME: "credentials.json" };
var CLI_CREDENTIALS_DEFAULT_PATH = `~/.config/${CLI_CREDENTIALS.DIR_NAME}/${CLI_CREDENTIALS.FILE_NAME}`;
var CREDIT_REPORT_MONTHS = 12;
var CREDIT_REPORT_PERIOD_PARAM = "period";
var CREDIT_REPORT_REFUSAL = { error: `${CREDIT_REPORT_PERIOD_PARAM} must be a month (YYYY-MM) of the last ${CREDIT_REPORT_MONTHS} months`, reason: API_ERROR.BAD_REQUEST, field: CREDIT_REPORT_PERIOD_PARAM };
var OBS_LONG_POLL_MAX_MS = 2e4;
var OBS_LONG_POLL_MAX_SEC = OBS_LONG_POLL_MAX_MS / 1e3;
var OBS_POLL_FLOOR_MS = 2e3;
function readRetryAfterMs(value, nowMs) {
  if (value === null || value.trim() === "") return null;
  const text = value.trim();
  const ms = /^\d+$/.test(text) ? Number(text) * 1e3 : /[a-z]/i.test(text) ? Date.parse(text) - nowMs : Number.NaN;
  return Number.isNaN(ms) ? null : Math.max(0, ms);
}
var OBS_QUERY = { CURSOR: "cursor", WAIT_SEC: "wait_sec", FROM_OFFSET: "from_offset", STATUS: "status", DAYS: "days", SCHEDULE_ID: "schedule_id" };
function obsRefusal(code, detail) {
  return { error: code, reason: code, detail };
}
var OBS_REFUSAL = { NEVER_RAN: obsRefusal(API_ERROR.RUN_NEVER_RAN, "this run was not dispatched to a VM"), INVALID_CURSOR: obsRefusal(API_ERROR.INVALID_CURSOR, "from_offset must be 0 or a next_offset that this run's output returned"), AGENT_OUTDATED_CURSOR: obsRefusal(API_ERROR.AGENT_OUTDATED_CURSOR, "the host that ran this run cannot read output from an offset; read it without from_offset"), HOST_GONE: obsRefusal(API_ERROR.HOST_GONE, "the host that ran this VM is no longer in the fleet"), OUTPUT_GONE: obsRefusal(API_ERROR.NO_FILE, "the host no longer holds this run's output"), INVALID_TIMELINE_CURSOR: obsRefusal(API_ERROR.INVALID_TIMELINE_CURSOR, "cursor must be a cursor that this run's timeline returned"), INVALID_DAYS: obsRefusal(API_ERROR.INVALID_DAYS, "days must be a whole number of days, 1 or more"), INVALID_WAIT: obsRefusal(API_ERROR.INVALID_WAIT, `wait_sec must be whole seconds from 0 to ${OBS_LONG_POLL_MAX_SEC}`), WAIT_REFUSED: obsRefusal(API_ERROR.WAIT_REFUSED, "too many open waits; retry after the Retry-After seconds"), UNAVAILABLE: obsRefusal(API_ERROR.OBS_UNAVAILABLE, "the read cannot be served now; retry after the Retry-After seconds") };
var PERMISSION = { TASKS_READ: "tasks.read", TASKS_WRITE: "tasks.write", DEPLOYMENTS_READ: "deployments.read", DEPLOYMENTS_WRITE: "deployments.write", RUNS_READ: "runs.read", RUNS_WRITE: "runs.write", SECRETS_READ: "secrets.read", SECRETS_WRITE: "secrets.write", HOOKS_READ: "hooks.read", HOOKS_WRITE: "hooks.write", SCHEDULES_READ: "schedules.read", SCHEDULES_WRITE: "schedules.write", USAGE_READ: "usage.read" };
var PERMISSIONS = new Set(Object.values(PERMISSION));
var PERMISSION_DESCRIPTION = { [PERMISSION.TASKS_READ]: "Read tasks", [PERMISSION.TASKS_WRITE]: "Create and delete tasks", [PERMISSION.DEPLOYMENTS_READ]: "Read deployments and build logs", [PERMISSION.DEPLOYMENTS_WRITE]: "Deploy, delete a deployment, ask for package advice", [PERMISSION.RUNS_READ]: "Read runs, logs, timeline, failures, VMs", [PERMISSION.RUNS_WRITE]: "Start, cancel, delete runs; stop VMs", [PERMISSION.SECRETS_READ]: "List secret names (values are never readable)", [PERMISSION.SECRETS_WRITE]: "Set and delete secrets", [PERMISSION.HOOKS_READ]: "List a task's hooks, read one hook", [PERMISSION.HOOKS_WRITE]: "Create and delete hooks; set notify", [PERMISSION.SCHEDULES_READ]: "List schedules, read one schedule", [PERMISSION.SCHEDULES_WRITE]: "Create, edit, pause, resume and delete schedules; a run at a later time also needs it", [PERMISSION.USAGE_READ]: "Usage, series, notifications" };
var KEY_LIST_QUERY = { USER: "user" };
var NOTIFICATION_KINDS = ["limit.reached", "limit.near", "runs.failing", "callback.failing", "schedule.missed", "pin.lost", "plan.changed", "hook.refused", "schedule.paused", "credit.low", "credit.empty", "credit.stopped", "credit.added"];
var NOTIFICATION_KIND_INFO = { "limit.reached": { class: "alert", severity: "critical", label: "Monthly limit reached" }, "limit.near": { class: "notification", severity: "warning", label: "Monthly limit near" }, "runs.failing": { class: "alert", severity: "warning", label: "Runs failing" }, "callback.failing": { class: "alert", severity: "warning", label: "Run callbacks failing" }, "schedule.missed": { class: "notification", severity: "warning", label: "Schedule did not run" }, "pin.lost": { class: "notification", severity: "warning", label: "Pinned VM lost" }, "plan.changed": { class: "notification", severity: "info", label: "Plan changed" }, "hook.refused": { class: "alert", severity: "warning", label: "Webhook refused" }, "schedule.paused": { class: "alert", severity: "warning", label: "Schedule paused" }, "credit.low": { class: "notification", severity: "warning", label: "Credits low" }, "credit.empty": { class: "alert", severity: "critical", label: "Out of credits" }, "credit.stopped": { class: "alert", severity: "critical", label: "Out of credits: work stopped" }, "credit.added": { class: "notification", severity: "info", label: "Credits added" } };
var ALERT_KINDS = NOTIFICATION_KINDS.filter((k) => NOTIFICATION_KIND_INFO[k].class === "alert");
var CRITICAL_ALERT_KINDS = ALERT_KINDS.filter((k) => NOTIFICATION_KIND_INFO[k].severity === "critical");
var NOTIFICATION_FILTERS = ["all", "unread", "open"];
var NOTIFICATION_QUERY = { FILTER: "filter", KIND: "kind", CURSOR: OBS_QUERY.CURSOR, LIMIT: "limit" };
var NOTIFICATION_REFUSAL = { INVALID_FILTER: obsRefusal(API_ERROR.INVALID_FILTER, `filter must be one of: ${NOTIFICATION_FILTERS.join(", ")}`), INVALID_KIND: obsRefusal(API_ERROR.INVALID_KIND, `kind must be one of: ${NOTIFICATION_KINDS.join(", ")}`), INVALID_LIMIT: obsRefusal(API_ERROR.INVALID_LIMIT, "limit must be a whole number, 1 or more"), INVALID_CURSOR: obsRefusal(API_ERROR.INVALID_CURSOR, "cursor must be a cursor that this list returned") };
var WEB_SITE_PATHS = { HOME: "/", TERMS: "/terms", PRIVACY: "/privacy", REFUNDS: "/refunds", PAY: "/pay", DOCS: "/docs", CLI_REFERENCE: "/docs/cli/all", PRICING: "/pricing" };
var siteHref = (origin, path) => `${origin}${path}`;
var LIVE_SITE_ORIGIN = "https://ignitify.dev";
var SITE_LINKS = { DOCS: siteHref(LIVE_SITE_ORIGIN, WEB_SITE_PATHS.DOCS) };
var isOffset = (v) => typeof v === "number" && Number.isSafeInteger(v) && v >= 0;
function placeOutputPage(fromOffset, reply) {
  const next = reply.next_offset;
  const bytes = typeof reply.bytes === "string" ? reply.bytes : "";
  if (!isOffset(next) || next < fromOffset || bytes !== "" && next === fromOffset) return { kind: "no-cursor" };
  return { kind: "page", bytes, nextOffset: next, full: reply.truncated === true && next > fromOffset };
}
function decideOutputStep(page, endedAt, readAt, idleMs) {
  if (page.full) return "read-now";
  if (page.bytes === "" && endedAt !== null && readAt - endedAt >= idleMs) return "stop";
  return "wait";
}
var nextCursor = (held, reply) => reply.cursor ?? held;
function timelineDone(reply, follow, held) {
  if (reply.complete) return true;
  return !follow && nextCursor(held, reply) === held;
}
function eventsToPrint(page, printedTail) {
  const fresh = (e) => !printedTail.has(e.id);
  const tail = page.tail.filter(fresh);
  const settledIds = new Set(page.events.map((e) => e.id));
  return { print: [...page.events.filter(fresh), ...tail], printedTail: new Set([...printedTail, ...tail.map((e) => e.id)].filter((id) => !settledIds.has(id))) };
}
function isLoopbackHost(hostname) {
  return hostname === "localhost" || hostname === "[::1]" || /^127(?:\.\d{1,3}){3}$/.test(hostname);
}
function keyUrlRefusal(url) {
  let u;
  try {
    u = new URL(url);
  } catch {
    return "not-url";
  }
  if (u.protocol === "https:") return null;
  if (u.protocol === "http:" && isLoopbackHost(u.hostname)) return null;
  return "insecure";
}
function nextPageCursor(rows, pageSize, idKey = "id") {
  if (rows.length === 0 || rows.length < pageSize) return void 0;
  const id = rows[rows.length - 1][idKey];
  return typeof id === "string" && id !== "" ? id : void 0;
}
async function* readPages(read) {
  let cursor;
  for (; ; ) {
    const page = await read(cursor);
    yield page;
    const next = page.next_cursor;
    if (next === null) return;
    if (typeof next !== "string" || next === "" || next === cursor) throw new Error("the server sent a page with no usable next_cursor");
    cursor = next;
  }
}
var DEFAULT_REQUEST_TIMEOUT_MS = 12e4;
var TRACE_HEADER = "x-correlation-id";
var HttpError = class extends Error {
  status;
  body;
  traceId;
  headers;
  constructor(status, body, statusText, traceId = null, headers = null) {
    super(`API ${status}: ${body || statusText}`);
    this.name = "HttpError";
    this.status = status;
    this.body = body;
    this.traceId = traceId;
    this.headers = headers;
  }
};
var RequestTimeoutError = class extends Error {
};
function httpErrorJson(e) {
  if (!(e instanceof HttpError)) return null;
  let body;
  try {
    body = JSON.parse(e.body);
  } catch {
    return null;
  }
  return isRecord(body) ? { status: e.status, body } : null;
}
async function parseJson(res) {
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, text, res.statusText, res.headers.get(TRACE_HEADER), res.headers);
  return text ? JSON.parse(text) : {};
}
function buildQuery(params) {
  const entries = Object.entries(params).filter(([, v]) => v !== void 0 && v !== "");
  const qs = new URLSearchParams(entries).toString();
  return qs ? `?${qs}` : "";
}
function encodeBody({ body, bodyText }) {
  if (bodyText !== void 0) return bodyText;
  if (body === void 0) return void 0;
  return typeof FormData !== "undefined" && body instanceof FormData ? body : JSON.stringify(body);
}
function firstAbort(sources) {
  const controller = new AbortController();
  const undo = sources.map((source) => {
    const stop = () => controller.abort(source.reason);
    if (source.aborted) stop();
    else source.addEventListener("abort", stop, { once: true });
    return () => source.removeEventListener("abort", stop);
  });
  return { signal: controller.signal, release: () => undo.forEach((remove) => remove()) };
}
async function request(url, opts = {}) {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const body = encodeBody(opts);
  const method = opts.method ?? "GET";
  const timeoutMs = opts.timeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS;
  const deadline = AbortSignal.timeout(timeoutMs);
  const { signal, release } = firstAbort(opts.signal === void 0 ? [deadline] : [opts.signal, deadline]);
  const redirect = opts.redirect === void 0 ? {} : { redirect: opts.redirect };
  try {
    const res = await fetchImpl(url, { method, headers: opts.headers, body, signal, ...redirect });
    opts.onCorrelationId?.(res.headers.get("x-correlation-id"));
    opts.onHeaders?.(res.headers);
    return await parseJson(res);
  } catch (e) {
    if (e?.name !== "TimeoutError" || opts.signal?.aborted === true && e === opts.signal.reason) throw e;
    const mayComplete = method === "GET" ? "" : " \u2014 the server may still complete it; check before you repeat";
    throw new RequestTimeoutError(`no answer from ${method} ${url} within ${Math.round(timeoutMs / 1e3)} s${mayComplete}`, { cause: e });
  } finally {
    release();
  }
}
var REAL_CLOCK = { sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)), now: () => Date.now() };
var isWait = (action) => action.kind === "wait";
var isLost = (end) => "kind" in end && end.kind === "lost";
function backoffDelayMs(attempt, cadence) {
  return cappedExponentialMs(attempt, cadence.BASE_MS, cadence.MAX_MS);
}
function isTransientError(e) {
  if (e instanceof HttpError) return e.status === 408 || e.status === 429 || e.status >= 500 && e.status <= 599;
  if (e instanceof TypeError) return true;
  return e instanceof Error && isRecord(e.cause) && e.cause["name"] === "TimeoutError";
}
function decidePollError(e, failuresInARow, failingForMs, grace) {
  if (!isTransientError(e)) return "give-up";
  return failuresInARow >= grace.MIN_TRIES && failingForMs >= grace.GRACE_MS ? "give-up" : "retry";
}
var fixedRetry = (delayMs, grace) => (error, failuresInARow, failingForMs) => decidePollError(error, failuresInARow, failingForMs, grace) === "give-up" ? { kind: "give-up" } : { kind: "retry", delayMs, counted: true };
async function pollUntil(loop) {
  const sleep = loop.clock?.sleep ?? REAL_CLOCK.sleep;
  const now = loop.clock?.now ?? REAL_CLOCK.now;
  const startedAt = now();
  const decideError = loop.decideError === void 0 ? fixedRetry(loop.retryDelayMs, loop.grace) : loop.decideError;
  let failures = 0;
  let firstFailureAt = 0;
  for (let attempt = 0; ; ) {
    let view;
    try {
      view = await loop.fetch();
    } catch (error) {
      if (failures === 0) firstFailureAt = now();
      failures += 1;
      const next = decideError(error, failures, now() - firstFailureAt);
      if (next.kind === "give-up") return { kind: "lost", error };
      if (!next.counted) failures = 0;
      loop.onRetry?.(error, next.delayMs);
      await sleep(next.delayMs);
      continue;
    }
    failures = 0;
    loop.onView?.(view);
    const action = loop.decide(view, now() - startedAt, attempt);
    if (!isWait(action)) return { action, view };
    loop.onWait?.(view, attempt);
    await sleep(action.delayMs);
    attempt += 1;
  }
}
function decideRunPoll(status, elapsedMs, attempt, budget) {
  if (isTerminalRunStatus(status)) return { kind: "settled", status };
  if (elapsedMs >= budget.TIMEOUT_MS) return { kind: "timeout", status };
  return { kind: "wait", delayMs: backoffDelayMs(attempt, budget) };
}
function decidePoll({ status, failure_reason }, elapsedMs, attempt, budget) {
  if (status === DEPLOYMENT_STATUS.READY) return { kind: "ready" };
  if (status === DEPLOYMENT_STATUS.FAILED) {
    return { kind: "failed", reason: failure_reason ?? "the build failed without recording a reason" };
  }
  if (status !== DEPLOYMENT_STATUS.BUILDING) {
    return { kind: "failed", reason: `deployment entered an unexpected status: ${status}` };
  }
  if (elapsedMs >= budget.TIMEOUT_MS) return { kind: "timeout" };
  return { kind: "wait", delayMs: backoffDelayMs(attempt, budget) };
}
export { API_ERROR, DEFAULT_REQUEST_TIMEOUT_MS, DEPLOYMENT_STATUS, HOOK_DELIVERY_HEADER, HOOK_DELIVERY_ID_MAX_CHARS, HOOK_SIGNATURE_HEADER, HOOK_SIGNATURE_PREFIX, HOOK_SIGNATURE_TOLERANCE_SEC, HOOK_TIMESTAMP_HEADER, HttpError, IDEMPOTENCY_KEY_HEADER, IDEMPOTENT_REPLAYED_HEADER, IF_NONE_MATCH_ANY, IF_NONE_MATCH_HEADER, KEY_LIST_QUERY, NOTIFICATION_QUERY, NOTIFY_SECRET_MIN_LENGTH, OBS_LONG_POLL_MAX_SEC, OBS_POLL_FLOOR_MS, OBS_QUERY, PAGE_LIMIT_DEFAULT, PAGE_LIMIT_MAX, PERMISSION, REAL_CLOCK, REFUSAL_REASON, RETRY_AFTER_HEADER, RUN_CANCEL_CAUSE, RUN_STATUS, RUN_WAIT_REASON, RequestTimeoutError, SCHEDULE_OVERLAP, SCHEDULE_STATUS, STOP_QUERY, TENANT_PATHS, backoffDelayMs, buildQuery, decideOutputStep, decidePoll, decidePollError, decideRunPoll, effectivePageLimit, eventsToPrint, hookSignedString, httpErrorJson, isDeliveryId, isLost, isRecord, isSha256Hex, isTerminalRunStatus, isTransientError, isValidIdempotencyKey, jitteredBackoffMs, keyUrlRefusal, nextCursor, nextPageCursor, parseJsonText, placeOutputPage, pollUntil, readPages, readRetryAfterMs, request, signedTimeWithin, timelineDone };
