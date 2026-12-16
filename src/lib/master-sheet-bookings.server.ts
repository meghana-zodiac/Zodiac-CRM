import { sign } from "node:crypto";
import { sumMasterSheetBookings } from "./master-sheet-bookings";

const spreadsheetId = "1YKDl1t462SdKJSWmVRv1UwzsNXligITZQCjbtwsgLOk";
const tokenUrl = "https://oauth2.googleapis.com/token";
const recentReadMs = 15_000;
type Snapshot = { totals: Record<string, number>; syncedAt: string };
let recent: Snapshot | undefined;
let inFlight: Promise<Snapshot> | undefined;
let token: { value: string; expiresAt: number } | undefined;

async function accessToken(credentials: string) {
  if (token && token.expiresAt > Date.now()) return token.value;
  const { client_email, private_key } = JSON.parse(credentials) as {
    client_email?: string;
    private_key?: string;
  };
  if (!client_email || !private_key) throw new Error("Missing Google service account credentials.");

  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claims = encode({
    iss: client_email,
    scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
    aud: tokenUrl,
    iat: now,
    exp: now + 3600,
  });
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${claims}`;
  const signature = sign("RSA-SHA256", Buffer.from(unsigned), private_key).toString("base64url");
  const response = await fetch(tokenUrl, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Google could not authorize the bookings integration.");
  const result = (await response.json()) as { access_token?: string; expires_in?: number };
  if (!result.access_token) throw new Error("Google returned no access token.");
  token = {
    value: result.access_token,
    expiresAt: Date.now() + ((result.expires_in ?? 0) - 60) * 1000,
  };
  return token.value;
}

async function readSheet(credentials: string): Promise<Snapshot> {
  const params = new URLSearchParams({ valueRenderOption: "UNFORMATTED_VALUE" });
  for (const range of ["'All Data'!H2:H", "'All Data'!J2:K", "'All Data'!X2:X"]) {
    params.append("ranges", range);
  }
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchGet?${params}`,
    {
      headers: { Authorization: `Bearer ${await accessToken(credentials)}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    },
  );
  if (response.status === 401) token = undefined;
  if (!response.ok) throw new Error("Google could not read the Master Sheet.");
  const body = (await response.json()) as {
    valueRanges?: Parameters<typeof sumMasterSheetBookings>[0];
  };
  return {
    totals: sumMasterSheetBookings(body.valueRanges ?? []),
    syncedAt: new Date().toISOString(),
  };
}

export async function masterSheetBookings() {
  const credentials = process.env["BOOKINGS_GOOGLE_SERVICE_ACCOUNT"];
  if (!credentials) return null;
  if (recent && Date.now() - Date.parse(recent.syncedAt) < recentReadMs) return recent;

  inFlight ??= readSheet(credentials)
    .then((snapshot) => (recent = snapshot))
    .finally(() => {
      inFlight = undefined;
    });
  return inFlight;
}
