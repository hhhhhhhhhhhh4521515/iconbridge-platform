import './zod-setup.js';
import { z } from 'zod';

/**
 * Account roles. Visitors are unauthenticated and have no role. PARTNER is a login of a
 * partner company: it reaches only its partner space and its own account (ADR-027).
 */
export const USER_ROLES = [
  'CANDIDATE',
  'VIEWER',
  'COUNTRY_AGENT',
  'RECRUITER',
  'SUPER_ADMIN',
  'PARTNER',
] as const;
export const userRoleSchema = z.enum(USER_ROLES);
export type UserRole = z.infer<typeof userRoleSchema>;

/**
 * Roles that can sign in to the admin area. VIEWER is read only; COUNTRY_AGENT only reaches
 * the candidates whose nationality is one of his countries (ADR-024).
 */
export const ADMIN_ROLES = [
  'VIEWER',
  'COUNTRY_AGENT',
  'RECRUITER',
  'SUPER_ADMIN',
] as const satisfies UserRole[];

/**
 * Built-in destinations. Destinations live in a database table so admins can add
 * countries; these codes are the ones the platform ships with.
 */
export const DESTINATION_CODES = ['MALTA', 'POLAND', 'CRUISE_SHIP'] as const;
export const destinationCodeSchema = z.enum(DESTINATION_CODES);
export type DestinationCode = z.infer<typeof destinationCodeSchema>;

export const DESTINATION_LABELS: Record<DestinationCode, string> = {
  MALTA: 'Malta',
  POLAND: 'Poland',
  CRUISE_SHIP: 'Cruise ship',
};

export const JOB_STATUSES = ['DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED'] as const;
export const jobStatusSchema = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof jobStatusSchema>;

/** Why a job is Closed: by a recruiter, its deadline, or every position filled (ADR-025). */
export const JOB_CLOSE_REASONS = ['MANUAL', 'DEADLINE_PASSED', 'POSITIONS_FILLED'] as const;
export const jobCloseReasonSchema = z.enum(JOB_CLOSE_REASONS);
export type JobCloseReason = z.infer<typeof jobCloseReasonSchema>;

/** Pipeline statuses, in the order an application moves through them. */
export const APPLICATION_PIPELINE = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'SHORTLISTED',
  'INTERVIEW',
  'OFFER',
  'CONTRACT_SIGNED',
  'VISA_PROCESSING',
  'VISA_APPROVED',
  'DEPLOYED',
] as const;

/** Statuses that take an application out of the pipeline. */
export const APPLICATION_EXIT_STATUSES = ['REJECTED', 'WITHDRAWN'] as const;

export const APPLICATION_STATUSES = [
  ...APPLICATION_PIPELINE,
  ...APPLICATION_EXIT_STATUSES,
] as const;
export const applicationStatusSchema = z.enum(APPLICATION_STATUSES);
export type ApplicationStatus = z.infer<typeof applicationStatusSchema>;

/**
 * An application at one of these steps holds one position of its job: from Contract signed
 * on (ADR-025). `hiredCount` is the number of such applications.
 */
export const POSITION_HOLDING_STATUSES = [
  'CONTRACT_SIGNED',
  'VISA_PROCESSING',
  'VISA_APPROVED',
  'DEPLOYED',
] as const satisfies readonly ApplicationStatus[];

export function holdsPosition(status: ApplicationStatus): boolean {
  return (POSITION_HOLDING_STATUSES as readonly ApplicationStatus[]).includes(status);
}

/** No further change is possible once an application is deployed, rejected or withdrawn. */
export function isFinalApplicationStatus(status: ApplicationStatus): boolean {
  return status === 'DEPLOYED' || status === 'REJECTED' || status === 'WITHDRAWN';
}

export const EMAIL_TOKEN_TYPES = ['VERIFY_EMAIL', 'RESET_PASSWORD', 'INVITATION'] as const;
export const emailTokenTypeSchema = z.enum(EMAIL_TOKEN_TYPES);
export type EmailTokenType = z.infer<typeof emailTokenTypeSchema>;

export const GENDERS = ['MALE', 'FEMALE', 'OTHER'] as const;
export const genderSchema = z.enum(GENDERS);
export type Gender = z.infer<typeof genderSchema>;

/** Highest level completed, lowest first. */
export const EDUCATION_LEVELS = [
  'NONE',
  'PRIMARY',
  'SECONDARY',
  'VOCATIONAL',
  'BACHELOR',
  'MASTER',
  'DOCTORATE',
] as const;
export const educationLevelSchema = z.enum(EDUCATION_LEVELS);
export type EducationLevel = z.infer<typeof educationLevelSchema>;

/** CEFR levels, lowest first, then NATIVE. */
export const LANGUAGE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'NATIVE'] as const;
export const languageLevelSchema = z.enum(LANGUAGE_LEVELS);
export type LanguageLevel = z.infer<typeof languageLevelSchema>;

export const DOCUMENT_TYPES = [
  'CV',
  'PASSPORT',
  'PHOTO',
  'DIPLOMA',
  'CERTIFICATE',
  'STCW',
  'SEAMAN_BOOK',
  'MEDICAL',
  'OTHER',
] as const;
export const documentTypeSchema = z.enum(DOCUMENT_TYPES);
export type DocumentType = z.infer<typeof documentTypeSchema>;

export const SALARY_PERIODS = ['HOUR', 'DAY', 'WEEK', 'MONTH', 'YEAR'] as const;
export const salaryPeriodSchema = z.enum(SALARY_PERIODS);
export type SalaryPeriod = z.infer<typeof salaryPeriodSchema>;

/**
 * Figures from before the platform existed, entered by the super admin.
 * The first three are per year and destination; the last two are single global figures.
 */
export const HISTORICAL_METRICS = [
  'VISAS_APPROVED',
  'CANDIDATES_DEPLOYED',
  'CANDIDATES_REGISTERED',
  'PARTNER_COMPANIES',
  'COUNTRIES_SERVED',
] as const;
export const historicalMetricSchema = z.enum(HISTORICAL_METRICS);
export type HistoricalMetric = z.infer<typeof historicalMetricSchema>;

export const GLOBAL_HISTORICAL_METRICS = [
  'PARTNER_COMPANIES',
  'COUNTRIES_SERVED',
] as const satisfies readonly HistoricalMetric[];

export function isGlobalHistoricalMetric(metric: HistoricalMetric): boolean {
  return (GLOBAL_HISTORICAL_METRICS as readonly HistoricalMetric[]).includes(metric);
}

/** Life of an email in the outbox. */
export const EMAIL_STATUSES = ['PENDING', 'SENT', 'FAILED', 'CANCELLED'] as const;
export type EmailStatus = (typeof EMAIL_STATUSES)[number];

/** Partner spaces (ADR-027): how a user belongs to a space. */
export const PARTNER_MEMBER_KINDS = ['STAFF', 'PARTNER'] as const;
export const partnerMemberKindSchema = z.enum(PARTNER_MEMBER_KINDS);
export type PartnerMemberKind = z.infer<typeof partnerMemberKindSchema>;

/** A partner's job demand is open or closed; members close and reopen it. */
export const PARTNER_JOB_STATUSES = ['OPEN', 'CLOSED'] as const;
export const partnerJobStatusSchema = z.enum(PARTNER_JOB_STATUSES);
export type PartnerJobStatus = z.infer<typeof partnerJobStatusSchema>;

/** Visa follow-up of a person put forward in a partner space. */
export const PARTNER_VISA_STATUSES = [
  'NOT_STARTED',
  'APPOINTMENT_BOOKED',
  'SUBMITTED',
  'APPROVED',
  'REFUSED',
] as const;
export const partnerVisaStatusSchema = z.enum(PARTNER_VISA_STATUSES);
export type PartnerVisaStatus = z.infer<typeof partnerVisaStatusSchema>;

/** Work permit of a partner application, followed before the visa (ADR-027, amendment 1). */
export const PARTNER_WORK_PERMIT_STATUSES = [
  'NOT_STARTED',
  'SUBMITTED',
  'APPROVED',
  'REFUSED',
] as const;
export const partnerWorkPermitStatusSchema = z.enum(PARTNER_WORK_PERMIT_STATUSES);
export type PartnerWorkPermitStatus = z.infer<typeof partnerWorkPermitStatusSchema>;

/** English level of a partner's candidate: none, or a CEFR level (ADR-027, amendment 4). */
export const PARTNER_ENGLISH_LEVELS = ['NONE', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;
export const partnerEnglishLevelSchema = z.enum(PARTNER_ENGLISH_LEVELS);
export type PartnerEnglishLevel = z.infer<typeof partnerEnglishLevelSchema>;

/** The three files of an application in a partner space, one current file each. */
export const PARTNER_FILE_KINDS = ['PASSPORT', 'CV', 'WORK_PERMIT'] as const;
export const partnerFileKindSchema = z.enum(PARTNER_FILE_KINDS);
export type PartnerFileKind = z.infer<typeof partnerFileKindSchema>;
