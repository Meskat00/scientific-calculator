/**
 * QR (SHIFT OPTN), milestone 11: the codes for what is on screen, drawn over
 * the app. ▲ ▼ page through several codes; AC (or ON) closes them. The
 * payload is taken when QR opens, so the codes match the screen behind them.
 */
import type { KeyId } from '../keys/keys';
import type { MachineState } from './machine';
import { QR_VERSION_OF, encodePayload, qrPayload, qrTexts } from '../qr/payload';

export interface QrState {
  /** The payload, base64url JSON. */
  readonly data: string;
  /** The code shown, from 0. */
  readonly page: number;
}

/** The texts of the codes for this state's QR, or null when they do not fit (Version 3). */
export function qrCodesOf(s: MachineState): string[] | null {
  return s.qr ? qrTexts(s.qr.data, QR_VERSION_OF[s.settings.qrCode]) : null;
}

export function openQr(s: MachineState): MachineState {
  return { ...s, qr: { data: encodePayload(qrPayload(s)), page: 0 } };
}

export function qrPress(s: MachineState, key: KeyId): MachineState {
  const qr = s.qr;
  if (!qr) return s;
  if (key === 'AC') return { ...s, qr: null };
  const count = qrCodesOf(s)?.length ?? 1;
  if (key === 'DOWN' && qr.page + 1 < count) return { ...s, qr: { ...qr, page: qr.page + 1 } };
  if (key === 'UP' && qr.page > 0) return { ...s, qr: { ...qr, page: qr.page - 1 } };
  return s;
}
