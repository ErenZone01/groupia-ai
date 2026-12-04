import { CreateCampaign } from '../../api/generated/models';
import { GroupageLine } from './groupage.store';

export interface GroupageCreationRecovery {
  key: string;
  body: CreateCampaign;
  lines: GroupageLine[];
  publish: boolean;
}
export class GroupageRecoveryError extends Error {}
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
/** Only a pending commercial command is stored, never a credential or a customer's data. */
export function readGroupageRecovery(raw: string): GroupageCreationRecovery {
  if (raw.length > 1_000_000) throw new Error('Reprise trop volumineuse.');
  const value = JSON.parse(raw) as GroupageCreationRecovery;
  if (!value || !uuid.test(value.key) || typeof value.publish !== 'boolean'
    || typeof value.body?.title !== 'string' || !value.body.title.trim() || value.body.title.length > 160
    || (value.body.description != null && (typeof value.body.description !== 'string' || value.body.description.length > 5000))
    || (value.body.closesAt != null && !Number.isFinite(Date.parse(value.body.closesAt)))
    || !Array.isArray(value.lines) || value.lines.length > 1000 || (value.publish && !value.lines.length)
    || value.lines.some(line => !line || !uuid.test(line.productVariantId)
      || typeof line.name !== 'string' || typeof line.variant !== 'string'
      || !Number.isSafeInteger(line.unitPrice) || line.unitPrice < 0)
    || new Set(value.lines.map(line => line.productVariantId)).size !== value.lines.length) {
    throw new Error('La demande de création enregistrée ne peut pas être relue.');
  }
  return value;
}
