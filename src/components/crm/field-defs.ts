import { CLIENT_ACTIVITY_STATUSES } from "@/lib/client-activity-status";
import { AGREEMENT_FIELDS } from "@/lib/agreement-details";
import { CALL_STATUSES } from "@/lib/call-status";
import type { FieldDef } from "./record-dialog";
import {
  ACTIVITY_STATUSES,
  BENCHMARK_METRICS,
  BENCHMARK_PERCENTILES,
  BGV_CHECK_TYPES,
  BGV_SERVICE_LINE,
  BGV_VERIFICATION_STATUSES,
  COMP_SERVICE_LINE,
  OD_DELIVERABLES,
  OD_SCOPES,
  OD_SERVICE_LINE,
  ACTIVITY_TYPES,
  ALL_COURSES,
  BATCH_STATUSES,
  BD_STAGES,
  bdStageLabel,
  CLIENT_TYPES,
  DELIVERY_MODES,
  LEAD_SOURCES,
  LEAD_PRIORITIES,
  SERVICE_LINES,
  TRAINING_STATUSES,
  TRAINING_TYPES,
  fullName,
} from "@/lib/crm";
import type { Account, Contact, Trainer, TrainingRequest } from "@/lib/crm";
import { teamMembers } from "./nav-data";

const opts = (values: readonly string[]) => values.map((value) => ({ value, label: value }));

const ownerField: FieldDef = {
  name: "owner_name",
  label: "Owner",
  type: "select",
  options: opts(teamMembers),
};

/** Service-line specific tracking fields, revealed when that line is selected. */
export const serviceDetailFields = (dependsOn: string): FieldDef[] => [
  // Background Verification (BGV)
  {
    name: "service_details.bgv_check_types",
    label: "BGV check types",
    span: 2,
    type: "select",
    options: opts(BGV_CHECK_TYPES),
    dependsOn,
    showWhen: [BGV_SERVICE_LINE],
  },
  {
    name: "service_details.bgv_monthly_volume",
    label: "Monthly candidate volume",
    type: "number",
    dependsOn,
    showWhen: [BGV_SERVICE_LINE],
  },
  {
    name: "service_details.bgv_tat_days",
    label: "SLA turnaround (days)",
    type: "number",
    dependsOn,
    showWhen: [BGV_SERVICE_LINE],
  },
  {
    name: "service_details.bgv_verification_status",
    label: "Verification status",
    type: "select",
    options: opts(BGV_VERIFICATION_STATUSES),
    dependsOn,
    showWhen: [BGV_SERVICE_LINE],
  },
  // OD Interventions & Change Management
  {
    name: "service_details.od_scope",
    label: "Intervention scope",
    span: 2,
    type: "select",
    options: opts(OD_SCOPES),
    dependsOn,
    showWhen: [OD_SERVICE_LINE],
  },
  {
    name: "service_details.od_duration",
    label: "Duration",
    dependsOn,
    showWhen: [OD_SERVICE_LINE],
  },
  {
    name: "service_details.od_sessions",
    label: "No. of sessions",
    type: "number",
    dependsOn,
    showWhen: [OD_SERVICE_LINE],
  },
  {
    name: "service_details.od_lead_consultant",
    label: "Lead OD consultant",
    type: "select",
    options: opts(teamMembers),
    dependsOn,
    showWhen: [OD_SERVICE_LINE],
  },
  {
    name: "service_details.od_deliverables",
    label: "Target deliverables",
    span: 2,
    type: "select",
    options: opts(OD_DELIVERABLES),
    dependsOn,
    showWhen: [OD_SERVICE_LINE],
  },
  // Salary Benchmarking & Comp Structure
  {
    name: "service_details.comp_target_roles",
    label: "Target roles",
    dependsOn,
    showWhen: [COMP_SERVICE_LINE],
  },
  {
    name: "service_details.comp_industry_sector",
    label: "Industry sector",
    dependsOn,
    showWhen: [COMP_SERVICE_LINE],
  },
  {
    name: "service_details.comp_metrics",
    label: "Benchmark metrics",
    span: 2,
    type: "select",
    options: opts(BENCHMARK_METRICS),
    dependsOn,
    showWhen: [COMP_SERVICE_LINE],
  },
  {
    name: "service_details.comp_percentile",
    label: "Target percentile",
    type: "select",
    options: opts(BENCHMARK_PERCENTILES),
    dependsOn,
    showWhen: [COMP_SERVICE_LINE],
  },
  {
    name: "service_details.comp_delivery_date",
    label: "Target delivery date",
    type: "date",
    dependsOn,
    showWhen: [COMP_SERVICE_LINE],
  },
];

export const accountFields: FieldDef[] = [
  { name: "name", label: "Client name", required: true },
  { name: "onboarded_on", label: "Confirmed onboarding date", type: "date", moreDetails: true },
  {
    name: "priority",
    label: "Priority",
    type: "select",
    options: opts(LEAD_PRIORITIES),
    moreDetails: true,
  },
  { name: "industry", label: "Industry", moreDetails: true },
  {
    name: "client_type",
    label: "Engagement type",
    type: "select",
    options: opts(CLIENT_TYPES),
    moreDetails: true,
  },
  { name: "city", label: "City", moreDetails: true },
  { name: "website", label: "Website", moreDetails: true },
  { name: "phone", label: "Phone 1", type: "tel" },
  { name: "phone_2", label: "Phone 2", type: "tel" },
  { name: "landline", label: "Landline", type: "tel" },
  { name: "email_addresses", label: "Company / shared emails", type: "textarea", span: 2 },
  {
    name: "notes",
    label: "Company remarks / proposal history",
    type: "textarea",
    span: 2,
    moreDetails: true,
  },
  { ...ownerField, moreDetails: true },
];

export const clientCreationFields: FieldDef[] = [
  ...accountFields,
  {
    name: "contract.activity_status",
    label: "Client activity status",
    moreDetails: true,
    type: "select",
    options: opts(CLIENT_ACTIVITY_STATUSES),
  },
  { name: "contract.recruiter", label: "Assigned recruiter" },
  ...AGREEMENT_FIELDS.map((field): FieldDef => ({
    name: `contract.agreement_details.${field.name}`,
    label: field.label,
    type: field.type,
    ...("options" in field
      ? { options: field.options.map((value) => ({ value, label: value })) }
      : {}),
  })),
  { name: "contract.approach_date", label: "Approach date(s)", moreDetails: true },
  { name: "contract.visit_date", label: "Visit date", type: "date", moreDetails: true },
  {
    name: "contract.mandate_received_date",
    label: "Mandate received date",
    type: "date",
    moreDetails: true,
  },
  {
    name: "contract.terms",
    label: "Commercial terms",
    type: "textarea",
    span: 2,
    moreDetails: true,
  },
  { name: "contract.notes", label: "Remarks", type: "textarea", span: 2, moreDetails: true },
];

export const leadFields: FieldDef[] = [
  { name: "company_name", label: "Current company", required: true, span: 2 },
  { name: "contact_name", label: "Name" },
  { name: "designation", label: "Designation" },
  { name: "priority", label: "Priority", type: "select", options: opts(LEAD_PRIORITIES) },
  { name: "call_status", label: "Call status", type: "select", options: opts(CALL_STATUSES) },
  { name: "notes", label: "Notes", type: "textarea", span: 2 },
  { name: "phone", label: "Phone 1", type: "tel" },
  { name: "phone_2", label: "Phone 2", type: "tel" },
  { name: "landline", label: "Landline", type: "tel" },
  { name: "email", label: "Email ID", type: "email" },
  { name: "email_2", label: "Email 2", type: "email" },
  { name: "linkedin_url", label: "LinkedIn URL" },
  { name: "industry", label: "Industry", moreDetails: true },
  { name: "city", label: "Current location", moreDetails: true },
  { name: "country", label: "Country (company / property)", moreDetails: true },
  { name: "age_or_dob", label: "Date of birth", type: "date", moreDetails: true },
  {
    name: "source",
    label: "Lead source",
    type: "select",
    options: opts(LEAD_SOURCES),
    moreDetails: true,
  },
  { name: "estimated_value", label: "Estimated value (₹)", type: "number", moreDetails: true },
  { ...ownerField, moreDetails: true },
];

export const contactFields = (accounts: Account[]): FieldDef[] => [
  { name: "first_name", label: "First name" },
  { name: "last_name", label: "Last name", required: true },
  { name: "email", label: "Email", type: "email" },
  { name: "linkedin_url", label: "LinkedIn URL" },
  { name: "phone", label: "Phone 1", type: "tel" },
  { name: "phone_2", label: "Phone 2", type: "tel" },
  { name: "landline", label: "Landline", type: "tel" },
  { name: "title", label: "Designation" },
  { name: "department", label: "Department" },
  {
    name: "account_id",
    label: "Corporate client",
    type: "select",
    options: accounts.map((account) => ({ value: account.id, label: account.name })),
  },
  ownerField,
  { name: "last_activity_date", label: "Last activity", type: "date" },
];

export const dealFields = (accounts: Account[], contacts: Contact[]): FieldDef[] => [
  {
    name: "deal_name",
    label: "Proposal name",
    required: true,
    span: 2,
  },
  { name: "amount", label: "Contract value (₹)", type: "number" },
  {
    name: "stage",
    label: "SLA pipeline stage",
    type: "select",
    required: true,
    defaultValue: "New Lead",
    options: BD_STAGES.map((stage) => ({ value: stage, label: bdStageLabel(stage) })),
  },
  { name: "service_line", label: "Service line", type: "select", options: opts(SERVICE_LINES) },
  {
    name: "account_id",
    label: "Corporate client",
    type: "select",
    options: accounts.map((account) => ({ value: account.id, label: account.name })),
  },
  {
    name: "contact_id",
    label: "Client contact",
    type: "select",
    options: contacts.map((contact) => ({
      value: contact.id,
      label: fullName(contact.first_name, contact.last_name),
    })),
  },
  { name: "closing_date", label: "Expected close", type: "date" },
  { name: "sla_signed_date", label: "SLA signed on", type: "date" },
  ownerField,
  ...serviceDetailFields("service_line"),
];

export const trainerFields: FieldDef[] = [
  { name: "full_name", label: "Trainer name", required: true },
  { name: "email", label: "Email", type: "email" },
  { name: "phone", label: "Phone", type: "tel" },
  {
    name: "training_type",
    label: "Training type",
    type: "select",
    required: true,
    defaultValue: "Technical",
    options: opts(TRAINING_TYPES),
  },
  {
    name: "expertise",
    label: "Expertise",
    span: 2,
  },
  { name: "rating", label: "Rating (/5)", type: "number" },
  { name: "day_rate", label: "Day rate (₹)", type: "number" },
  { name: "bio", label: "Profile summary", type: "textarea" },
  ownerField,
];

export const trainingRequestFields = (accounts: Account[], trainers: Trainer[]): FieldDef[] => [
  {
    name: "account_id",
    label: "Corporate client",
    type: "select",
    options: accounts.map((account) => ({ value: account.id, label: account.name })),
  },
  { name: "client_name", label: "Client name (if new)" },
  {
    name: "training_type",
    label: "Training type",
    type: "select",
    required: true,
    defaultValue: "Technical",
    options: opts(TRAINING_TYPES),
  },
  {
    name: "course_topic",
    label: "Course / topic",
    required: true,
    type: "select",
    options: opts(ALL_COURSES),
  },
  {
    name: "trainer_id",
    label: "Assigned trainer",
    type: "select",
    options: trainers.map((trainer) => ({ value: trainer.id, label: trainer.full_name })),
  },
  { name: "participants", label: "No. of participants", type: "number" },
  { name: "start_date", label: "Batch start", type: "date" },
  { name: "end_date", label: "Batch end", type: "date" },
  {
    name: "status",
    label: "L&D pipeline stage",
    type: "select",
    required: true,
    defaultValue: "Inquiry Received",
    options: opts(TRAINING_STATUSES),
  },
  { name: "budget", label: "Budget (₹)", type: "number" },
  ownerField,
  { name: "notes", label: "Notes", type: "textarea" },
];

export const trainingBatchFields = (
  requests: TrainingRequest[],
  trainers: Trainer[],
): FieldDef[] => [
  { name: "batch_code", label: "Batch code", required: true },
  { name: "course_topic", label: "Course / topic", type: "select", options: opts(ALL_COURSES) },
  {
    name: "training_type",
    label: "Training type",
    type: "select",
    required: true,
    defaultValue: "Technical",
    options: opts(TRAINING_TYPES),
  },
  {
    name: "request_id",
    label: "Linked request",
    type: "select",
    options: requests.map((request) => ({ value: request.id, label: request.course_topic })),
  },
  {
    name: "trainer_id",
    label: "Assigned trainer",
    type: "select",
    options: trainers.map((trainer) => ({ value: trainer.id, label: trainer.full_name })),
  },
  { name: "participants", label: "Participants", type: "number" },
  { name: "start_date", label: "Start date", type: "date" },
  { name: "end_date", label: "End date", type: "date" },
  { name: "mode", label: "Delivery mode", type: "select", options: opts(DELIVERY_MODES) },
  {
    name: "status",
    label: "Batch status",
    type: "select",
    required: true,
    defaultValue: "Scheduled",
    options: opts(BATCH_STATUSES),
  },
  ownerField,
  { name: "notes", label: "Notes", type: "textarea" },
];

export const activityFields = (
  type?: string,
  relatedRecords: { value: string; label: string }[] = [],
): FieldDef[] => [
  { name: "title", label: "Subject", required: true, span: 2 },
  {
    name: "activity_type",
    label: "Type",
    type: "select",
    required: true,
    defaultValue: type ?? "Task",
    options: opts(type ? [type] : ACTIVITY_TYPES),
  },
  {
    name: "status",
    label: "Status",
    type: "select",
    required: true,
    defaultValue: "Pending",
    options: opts(ACTIVITY_STATUSES),
  },
  {
    name: "meeting_mode",
    label: "Meeting type",
    type: "select",
    options: [
      { value: "virtual", label: "Video / online" },
      { value: "in_person", label: "In person" },
    ],
    dependsOn: "activity_type",
    showWhen: ["Meeting"],
  },
  { name: "due_date", label: "Date & time", type: "datetime" },
  {
    name: "priority",
    label: "Priority",
    type: "select",
    required: true,
    defaultValue: "Medium",
    options: opts(["Low", "Medium", "High"]),
  },
  { name: "reminder_at", label: "Reminder", type: "datetime" },
  ownerField,
  {
    name: "related_to_type",
    label: "Related to",
    type: "select",
    options: opts([
      "Corporate Lead",
      "Client",
      "Client Contact",
      "Training Request",
      "Training Batch",
    ]),
  },
  {
    name: "related_to_id",
    label: "Linked CRM record",
    type: "select",
    options: relatedRecords,
    span: 2,
  },
  {
    name: "service_line",
    label: "Service line",
    type: "select",
    options: opts(SERVICE_LINES),
  },
  ...serviceDetailFields("service_line"),
  ...(type === "Task"
    ? [
        {
          name: "service_details.contact_phone",
          label: "Contact phone 1",
          type: "tel" as const,
        },
        {
          name: "service_details.contact_phone_2",
          label: "Contact phone 2",
          type: "tel" as const,
        },
        {
          name: "service_details.contact_landline",
          label: "Contact landline",
          type: "tel" as const,
        },
        {
          name: "service_details.contact_email",
          label: "Contact email 1",
          type: "email" as const,
        },
        {
          name: "service_details.contact_email_2",
          label: "Contact email 2",
          type: "email" as const,
        },
      ]
    : []),
  { name: "notes", label: "Notes", type: "textarea" },
];
