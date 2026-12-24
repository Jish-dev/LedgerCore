import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IJournalSequence extends Document {
  companyId: Types.ObjectId;
  bookId: Types.ObjectId;
  prefix: string;
  year: number;
  lastNumber: number;
}

const JournalSequenceSchema = new Schema<IJournalSequence>(
  {
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true },
    bookId: { type: Schema.Types.ObjectId, ref: 'AccountingBook', required: true },
    prefix: { type: String, required: true, uppercase: true, trim: true },
    year: { type: Number, required: true },
    lastNumber: { type: Number, required: true, default: 0 },
  },
  { timestamps: true }
);

JournalSequenceSchema.index({ bookId: 1, prefix: 1, year: 1 }, { unique: true });

export const JournalSequence = mongoose.model<IJournalSequence>('JournalSequence', JournalSequenceSchema);

