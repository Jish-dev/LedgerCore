import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IBranch extends Document {
  companyId: Types.ObjectId;
  code: string;
  name: string;
  address?: string;
  isHeadOffice: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BranchSchema = new Schema<IBranch>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    isHeadOffice: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

BranchSchema.index({ companyId: 1, code: 1 }, { unique: true });

export const Branch = mongoose.model<IBranch>('Branch', BranchSchema);

