import mongoose, { Document, Schema, Types } from 'mongoose';
import { USER_ROLES, UserRole } from '../types/accounting';

export interface IOverviewWidgetsPref {
  showPrimaryKpis: boolean;
  showLiquidBalances: boolean;
  showStatusAndQueues: boolean;
  showIntegrity: boolean;
  showRecentJournals: boolean;
}

export interface IUserPreferences {
  theme: 'light' | 'dark';
  accentColor: string;
  compactSidebar: boolean;
  sidebarStyle: 'match' | 'dark' | 'light';
  density: 'compact' | 'comfortable' | 'spacious';
  borderRadius: 'sharp' | 'rounded' | 'pill';
  fontFamily: 'inter' | 'system' | 'mono';
  cardStyle: 'bordered' | 'elevated' | 'flat';
  brandTitle: string;
  brandSubtitle: string;
  brandMark: string;
  hiddenNavPaths: string[];
  overviewWidgets: IOverviewWidgetsPref;
}

export interface IUser extends Document {
  name: string;
  email: string;
  phone?: string;
  jobTitle?: string;
  passwordHash: string;
  role: UserRole;
  companyId: Types.ObjectId;
  allowedBranchIds: Types.ObjectId[];
  preferences?: Partial<IUserPreferences>;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: { type: String, trim: true },
    jobTitle: { type: String, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: USER_ROLES, required: true, default: 'READ_ONLY' },
    companyId: { type: Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    allowedBranchIds: [{ type: Schema.Types.ObjectId, ref: 'Branch' }],
    preferences: {
      theme: { type: String, enum: ['light', 'dark'], default: 'light' },
      accentColor: { type: String, default: '#4f46e5' },
      compactSidebar: { type: Boolean, default: false },
      sidebarStyle: { type: String, enum: ['match', 'dark', 'light'], default: 'match' },
      density: { type: String, enum: ['compact', 'comfortable', 'spacious'], default: 'comfortable' },
      borderRadius: { type: String, enum: ['sharp', 'rounded', 'pill'], default: 'rounded' },
      fontFamily: { type: String, enum: ['inter', 'system', 'mono'], default: 'inter' },
      cardStyle: { type: String, enum: ['bordered', 'elevated', 'flat'], default: 'bordered' },
      brandTitle: { type: String, default: 'LedgerCore ERP' },
      brandSubtitle: { type: String, default: 'Double-Entry Accounting' },
      brandMark: { type: String, default: 'LC' },
      hiddenNavPaths: { type: [String], default: [] },
      overviewWidgets: {
        showPrimaryKpis: { type: Boolean, default: true },
        showLiquidBalances: { type: Boolean, default: true },
        showStatusAndQueues: { type: Boolean, default: true },
        showIntegrity: { type: Boolean, default: true },
        showRecentJournals: { type: Boolean, default: true },
      },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const User = mongoose.model<IUser>('User', UserSchema);
