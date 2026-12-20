import axios from 'axios';
import { randomUUID } from 'expo-crypto';
import { loadTokens, storeTokens, type AuthTokens } from './tokens';
export const origin = process.env.EXPO_PUBLIC_API_URL ?? 'http://127.0.0.1:8091';
const client = axios.create({ baseURL: origin + '/api/courier', timeout: 15000 });
export type Body = Record<string, unknown>;
export type Result = { reference?: string; branch?: Branch; city?: string; sent?: boolean };
let rotating: Promise<AuthTokens> | undefined;
async function rotate(tokens: AuthTokens) {
  const { data } = await client.post('/auth/refresh', { refreshToken: tokens.refreshToken });
  await storeTokens(data.data);
  return data.data;
}
export async function api<T = Result>(path: string, body?: Body, key = randomUUID() as string): Promise<T> {
  const auth = path.startsWith('/auth/');
  const tokens = auth ? null : await loadTokens();
  const request = (access?: string) =>
    client.request({
      url: path,
      method: body ? 'POST' : 'GET',
      data: body,
      headers: { 'Idempotency-Key': key, ...(access ? { Authorization: 'Bearer ' + access } : {}) },
    });
  const response = await request(tokens?.accessToken).catch(async (e) => {
    if (!tokens || e.response?.status !== 401) throw e;
    const current = await loadTokens();
    if (!current) throw e;
    const next =
      current.accessToken !== tokens.accessToken
        ? current
        : await (rotating ??= rotate(tokens).finally(() => {
            rotating = undefined;
          }));
    return request(next.accessToken);
  });
  if (auth && response.data.data.accessToken) await storeTokens(response.data.data);
  if (path === '/logout') await storeTokens(null);
  return response.data.data;
}
export type Branch = {
  id: string;
  name: string;
  addressText: string;
  logoUrl: string;
  latitude: number;
  longitude: number;
};
export type Case = {
  id: string;
  reason: string;
  note: string;
  outcome: string | null;
  updatedAt: string;
  orderId: string;
};
export type Job = {
  messages?: { id: string; kind: string; reason: string; createdAt: string }[];
  returnPresent?: boolean;
  orderId: string;
  assignmentId: string | null;
  stage: string;
  version: number;
  audience: string;
  expiresAt: string | null;
  restaurant: Branch & { logo: string; address: string; phone: string | null };
  area: string;
  destination: null | {
    latitude: number;
    longitude: number;
    addressText: string;
    name: string;
    phone: string;
    apartment: string;
    floor: string;
    entrance: string;
    comment: string;
  };
  approachM: number;
  routeM: number;
  approachSec: number;
  routeSec: number;
  remainingM: number;
  etaSec: number | null;
  food: number;
  fee: number;
  total: number;
  method: string;
  collectedAt: string | null;
  hold: string;
  issue: Case | null;
};
export type Ledger = {
  reference: string;
  orderId: string | null;
  kind: string;
  amount: number;
  status: string;
  createdAt: string;
};
export type Receipt = {
  id: string;
  orderId: string;
  kind: string;
  reason: string;
  createdAt: string;
  detail: {
    name: string;
    routeM: number;
    transport: string;
    method: string;
    food: number;
    total: number;
    earnedUzs: number;
  };
};
export type State = {
  profile: {
    id: string;
    branchId: string | null;
    city: string;
    transport: string;
    review: string;
    correction: string;
    photo: string | null;
    shiftAt: string | null;
    endAt: string | null;
    finishShift: boolean;
    available: number;
    held: number;
    pending: number;
    destination: boolean;
    lat: number;
    lng: number;
  };
  user: { name: string; phone: string; email: string };
  branch: Branch | null;
  evidence: boolean;
  quickStart: boolean;
  demoIdentity: boolean;
  radius: number;
  simulate: boolean;
  locationFresh: boolean;
  trip: Job | null;
  offers: Job[];
  ledger: Ledger[];
  history: Receipt[];
  cases: Case[];
};
export type Run = (path: string, body?: Body, next?: string, done?: (result: Result) => void) => Promise<void>;
