/** Google uses 403 for configuration, consent and quota errors; don't conflate them. */
export function calendarErrorMessage(status: number, body: unknown): string {
  const error = (
    body as {
      error?: {
        message?: string;
        status?: string;
        errors?: { reason?: string }[];
        details?: { reason?: string; metadata?: { consumer?: string } }[];
      };
    }
  )?.error;
  const reasons = [
    error?.status,
    ...(error?.errors ?? []).map((e) => e.reason),
    ...(error?.details ?? []).map((e) => e.reason),
  ].join(" ");
  const text = error?.message ?? "";
  if (status === 401)
    return "Google access has expired. Reconnect Calendar using your CRM Google account.";
  if (
    /SERVICE_DISABLED|accessNotConfigured|API.*(?:disabled|not been used)/i.test(
      reasons + " " + text,
    )
  ) {
    const consumer = error?.details?.find((d) => d.metadata?.consumer)?.metadata?.consumer;
    const project =
      consumer?.match(/^projects\/(\d+)$/)?.[1] ?? text.match(/project\s+(\d+)/i)?.[1];
    return `Google Calendar API is disabled${project ? ` for Google project ${project}` : " for the CRM’s Google project"}. An admin must enable it, then select Sync now.`;
  }
  if (
    /ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions|insufficient.*scope/i.test(
      reasons + " " + text,
    )
  )
    return "Calendar permission was not granted. Reconnect Calendar and allow access to view calendar events.";
  if (
    status === 429 ||
    /rateLimitExceeded|quotaExceeded|RESOURCE_EXHAUSTED|userRateLimitExceeded/.test(reasons)
  )
    return "Google Calendar is temporarily limiting requests. Wait a few minutes, then select Sync now.";
  if (status === 403)
    return "Google denied calendar access. Your Workspace admin may need to allow the CRM to read Calendar. Reconnect with your CRM Google account if access was declined.";
  return "Google Calendar could not be read. Try syncing again.";
}
export function calendarSetupUrl(message: string): string | null {
  const project = message.match(/Google Calendar API is disabled for Google project (\d+)/)?.[1];
  return project
    ? `https://console.cloud.google.com/apis/library/calendar-json.googleapis.com?project=${project}`
    : null;
}
export function calendarOAuthOptions(origin: string, path: string, email: string) {
  return {
    redirectTo: `${origin}${path === "/meetings" ? "/meetings" : "/daily-performance"}`,
    skipBrowserRedirect: true,
    scopes: "openid email profile https://www.googleapis.com/auth/calendar.events.readonly",
    queryParams: { prompt: "consent", login_hint: email, include_granted_scopes: "true" },
  };
}
