import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { User } from '../models/User';
import { Permission, ROLE_PERMISSIONS, UserRole } from '../types/accounting';
import { AppError, ForbiddenError, UnauthorizedError } from '../utils/errors';

export interface AuthUserContext {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  companyId: string;
  allowedBranchIds: string[];
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUserContext;
}

export function signToken(user: { _id: Types.ObjectId | string; role: UserRole; companyId: Types.ObjectId | string }): string {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      companyId: String(user.companyId),
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] }
  );
}

export async function requireAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    if (!token) {
      throw new UnauthorizedError('Missing Bearer token');
    }

    const payload = jwt.verify(token, env.JWT_SECRET) as { sub: string };
    const user = await User.findById(payload.sub).lean();
    if (!user || !user.isActive) {
      throw new UnauthorizedError('User account not found or inactive');
    }

    req.user = {
      id: String(user._id),
      name: user.name,
      email: user.email,
      role: user.role,
      companyId: String(user.companyId),
      allowedBranchIds: (user.allowedBranchIds || []).map(String),
    };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
    } else {
      next(new UnauthorizedError('Invalid or expired authentication token'));
    }
  }
}

export function hasPermission(role: UserRole, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role];
  return perms ? perms.has(permission) : false;
}

export function requirePermission(...permissions: Permission[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      return next(new UnauthorizedError());
    }
    const allowed = permissions.every((perm) => hasPermission(req.user!.role, perm));
    if (!allowed) {
      return next(
        new ForbiddenError(
          `Role ${req.user.role} lacks required permission(s): ${permissions.join(', ')}`
        )
      );
    }
    next();
  };
}

export function assertCompanyScope(reqUser: AuthUserContext, requestedCompanyId?: string): string {
  if (requestedCompanyId && String(requestedCompanyId) !== reqUser.companyId) {
    throw new ForbiddenError('Cross-company data access is prohibited');
  }
  return reqUser.companyId;
}

export function assertBranchAccess(reqUser: AuthUserContext, branchId: string): void {
  if (reqUser.allowedBranchIds.length > 0 && !reqUser.allowedBranchIds.includes(String(branchId))) {
    throw new ForbiddenError('Access denied for the requested branch');
  }
}

