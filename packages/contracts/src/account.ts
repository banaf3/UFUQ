/**
 * Account, progress and analytics contracts (account.v1; report UC-101, UC-104, UC-105).
 * Probabilities are model estimates of the learner's mastery, never grades (report
 * section 2.5.5): the web labels them so.
 */

export type AccountContractVersion = 'account.v1';
export const ACCOUNT_CONTRACT_VERSION: AccountContractVersion = 'account.v1';

export type AccountRoleV1 = 'LEARNER' | 'ADMIN';

export interface AccountUserV1 {
  readonly contractVersion: AccountContractVersion;
  /** The learner id lessons use for this account (`u-<id>`). */
  readonly learnerId: string;
  readonly name: string;
  readonly email: string;
  readonly role: AccountRoleV1;
}

export interface RegisterRequestV1 {
  readonly name: string;
  readonly email: string;
  readonly password: string;
}

export interface LoginRequestV1 {
  readonly email: string;
  readonly password: string;
}

export interface SkillProgressV1 {
  readonly knowledgeComponentId: string;
  readonly name: string;
  /** Null until the learner has a mastery row for the current configuration. */
  readonly masteryProbability: number | null;
  readonly scaffoldState: 'GUIDED' | 'FADING' | 'INDEPENDENT' | null;
  /**
   * The server's mastery decision: the configuration's threshold policy applied to the
   * current mastery (false without a mastery row or a threshold policy).
   */
  readonly meetsMasteryThreshold: boolean;
  /** The threshold is met and a first try without help was correct (IMP-032). */
  readonly mastered: boolean;
  /** The next question on this skill comes without help. */
  readonly nextWithoutHelp: boolean;
  readonly attempts: number;
  readonly correct: number;
  readonly lastUpdated: string | null;
}

export interface ProgressV1 {
  readonly contractVersion: AccountContractVersion;
  readonly user: AccountUserV1;
  /** The configuration's mastery threshold, when it has one. */
  readonly masteryThreshold: number | null;
  readonly skills: readonly SkillProgressV1[];
  readonly sessions: readonly {
    readonly lessonId: string;
    readonly locationName: string;
    readonly scenarioId?: string;
    readonly routeId: string;
    readonly startTime: string;
    readonly endTime: string | null;
    readonly attempts: number;
    readonly correct: number;
    /** True when the session completed with zero visual hints shown (unaided / INDEPENDENT). */
    readonly unaided?: boolean;
  }[];
  readonly inProgressPhaseIds?: readonly string[];
  /** Watched orientations and phases with a completed assessment, distinct from BKT mastery. */
  readonly completedPhaseIds?: readonly string[];
  readonly attempts: readonly {
    readonly time: string;
    readonly knowledgeComponentId: string;
    readonly stepId: string;
    readonly responseStatus: string;
    readonly hintsShown: boolean;
    readonly scaffoldState: string | null;
    readonly masteryBefore: number;
    readonly masteryAfter: number;
    readonly timeTakenSeconds: number;
  }[];
}

export interface AnalyticsV1 {
  readonly contractVersion: AccountContractVersion;
  readonly totals: {
    readonly learners: number;
    readonly administrators: number;
    readonly sessions: number;
    readonly completedSessions: number;
    readonly attempts: number;
    readonly correctAttempts: number;
  };
  readonly masteryThreshold: number | null;
  readonly skills: readonly {
    readonly knowledgeComponentId: string;
    readonly name: string;
    readonly learners: number;
    readonly meanMastery: number | null;
    readonly learnersMastered: number;
    readonly attempts: number;
    readonly correct: number;
  }[];
  readonly attemptsByDay: readonly { readonly day: string; readonly attempts: number }[];
  readonly recentLogs: readonly {
    readonly time: string;
    readonly eventType: string;
    readonly description: string;
    readonly userId: number | null;
  }[];
}

/** One account as an administrator sees it: sign-in details only, never answers or mastery. */
export interface ManagedAccountV1 {
  readonly userId: number;
  readonly name: string;
  readonly email: string;
  readonly role: AccountRoleV1;
  /** LOCKED: too many failed sign-ins, for a short time. BLOCKED: by an administrator. */
  readonly status: 'ACTIVE' | 'LOCKED' | 'BLOCKED';
  readonly createdAt: string;
  readonly lastSignIn: string | null;
}

export interface AccountListV1 {
  readonly contractVersion: AccountContractVersion;
  readonly accounts: readonly ManagedAccountV1[];
}

export type AccountActionV1 =
  | { readonly action: 'BLOCK' | 'UNBLOCK' | 'UNLOCK' | 'SIGN_OUT' }
  | { readonly action: 'SET_PASSWORD'; readonly password: string };

type Parsed<T> = { ok: true; value: T } | { ok: false; reason: string };

function fields(value: unknown, allowed: readonly string[]): Record<string, unknown> | string {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return 'Body must be an object.';
  const body = value as Record<string, unknown>;
  for (const key of Object.keys(body)) if (!allowed.includes(key)) return `Unknown field ${key}.`;
  return body;
}

const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,63}\.[^\s@]{2,}$/;
/** OWASP ASVS 5.0 V6.2: at least 8 characters, at least 64 allowed, no composition rules. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 64;

const PASSWORD_RULE = `Use a password of ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`;
const passwordFits = (password: string) => {
  const length = [...password].length;
  return length >= PASSWORD_MIN_LENGTH && length <= PASSWORD_MAX_LENGTH;
};

export function parseAccountAction(value: unknown): Parsed<AccountActionV1> {
  const body = fields(value, ['action', 'password']);
  if (typeof body === 'string') return { ok: false, reason: body };
  const { action, password } = body;
  if (action === 'SET_PASSWORD')
    return typeof password === 'string' && passwordFits(password)
      ? { ok: true, value: { action, password } }
      : { ok: false, reason: PASSWORD_RULE };
  if (
    password === undefined &&
    (action === 'BLOCK' || action === 'UNBLOCK' || action === 'UNLOCK' || action === 'SIGN_OUT')
  )
    return { ok: true, value: { action } };
  return { ok: false, reason: 'Unknown account action.' };
}

export function parseRegisterRequest(value: unknown): Parsed<RegisterRequestV1> {
  const body = fields(value, ['name', 'email', 'password']);
  if (typeof body === 'string') return { ok: false, reason: body };
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (name.length < 1 || name.length > 100) return { ok: false, reason: 'Enter your name.' };
  if (email.length > 100 || !EMAIL.test(email))
    return { ok: false, reason: 'Enter a valid email address.' };
  if (!passwordFits(password)) return { ok: false, reason: PASSWORD_RULE };
  if (password.toLowerCase() === email)
    return { ok: false, reason: 'Do not use your email address as the password.' };
  return { ok: true, value: { name, email, password } };
}

export function parseLoginRequest(value: unknown): Parsed<LoginRequestV1> {
  const body = fields(value, ['email', 'password']);
  if (typeof body === 'string') return { ok: false, reason: body };
  if (typeof body.email !== 'string' || typeof body.password !== 'string')
    return { ok: false, reason: 'Email and password are required.' };
  if (body.email.length > 100 || body.password.length > 4 * PASSWORD_MAX_LENGTH)
    return { ok: false, reason: 'Email or password is too long.' };
  return { ok: true, value: { email: body.email.trim().toLowerCase(), password: body.password } };
}
