import { UserRole } from './user-role';

export type UserResponse = {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  isActive: boolean;
  status: 'pending' | 'active' | 'deactivated';
  inviteExpiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
