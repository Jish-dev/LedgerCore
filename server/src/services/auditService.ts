import { ClientSession, Types } from 'mongoose';
import { AccountingAuditLog } from '../models/AccountingAuditLog';
import { AuthUserContext } from '../middleware/auth';

export interface AuditParams {
  companyId: Types.ObjectId | string;
  bookId?: Types.ObjectId | string;
  entityType: string;
  entityId: string;
  action: string;
  actor: AuthUserContext;
  before?: unknown;
  after?: unknown;
  metadata?: unknown;
  session?: ClientSession | null;
}

export async function recordAuditLog(params: AuditParams): Promise<void> {
  await AccountingAuditLog.create(
    [
      {
        companyId: params.companyId,
        bookId: params.bookId,
        entityType: params.entityType,
        entityId: params.entityId,
        action: params.action,
        actorId: params.actor.id,
        actorName: params.actor.name,
        actorRole: params.actor.role,
        before: params.before,
        after: params.after,
        metadata: params.metadata,
        timestamp: new Date(),
      },
    ],
    params.session ? { session: params.session } : undefined
  );
}

