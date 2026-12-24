import mongoose, { Document, Schema } from 'mongoose';

export interface ICompany extends Document {
  code: string;
  name: string;
  taxId?: string;
  email?: string;
  phone?: string;
  address?: string;
  baseCurrency: string;
  fiscalYearStartMonth: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CompanySchema = new Schema<ICompany>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    taxId: { type: String, trim: true },
    email: { type: String, trim: true },
    phone: { type: String, trim: true },
    address: { type: String, trim: true },
    baseCurrency: { type: String, required: true, uppercase: true, default: 'USD' },
    fiscalYearStartMonth: { type: Number, required: true, min: 1, max: 12, default: 1 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Company = mongoose.model<ICompany>('Company', CompanySchema);

