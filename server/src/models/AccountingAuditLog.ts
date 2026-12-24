import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IAccountingAuditLog extends Document {
  companyId: Types.ObjectId;
  bookId?: Types.ObjectId;
  entityType: string;
  entityId: string;
  action: string;
  actorId: Types.ObjectId;
  actorName: string;
  actorRole: string;
  before?: unknown;
  after?: unknown;
  metadata?: unknown;
  timestamp: Date;
}

const AccountingAuditLogSchema = new Schema<IAccountingAuditLog>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', index: true },
    entityType: { type: String, required: true, index: true },
    entityId: { type: String, required: true, index: true },
    action: { type: String, required: true, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    before: { type: Schema.Types.Mixed },
    after: { type: Schema.Types.Mixed },
    metadata: { type: Schema.Types.Mixed },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false }
);

export const AccountingAuditLog = mongoose.model<IAccountingAuditLog>(
  'AccountingAuditLog',
  AccountingAuditLogSchema
);

