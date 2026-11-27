import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserResponse } from '../users/user-response.type';
import { ROLES_KEY } from './roles.decorator';
import { UserRole } from '../users/user-role';

// Runs after JwtAuthGuard. request.user is the User freshly loaded from the
// database by the JWT strategy, so a role change applies immediately.
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!roles || roles.length === 0) {
      return true;
    }

    const user = context
      .switchToHttp()
      .getRequest<{ user?: UserResponse }>().user;

    return !!user && roles.includes(user.role);
  }
}
