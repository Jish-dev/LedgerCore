import mongoose, { Document, Schema } from 'mongoose';

export interface ICurrency extends Document {
  code: string;
  name: string;
  symbol: string;
  precision: number;
  exchangeRateToBase: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const CurrencySchema = new Schema<ICurrency>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    symbol: { type: String, required: true, trim: true },
    precision: { type: Number, required: true, min: 0, max: 4, default: 2 },
    exchangeRateToBase: { type: Number, required: true, min: 0.000001, default: 1 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Currency = mongoose.model<ICurrency>('Currency', CurrencySchema);

