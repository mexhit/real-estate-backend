import { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { UserRole } from '../users/user-role';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const contextFor = (user: unknown) =>
    ({
      getHandler: () => undefined,
      getClass: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as unknown as ExecutionContext;
  const guardRequiring = (roles?: UserRole[]) => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue(roles),
    } as unknown as Reflector;
    return new RolesGuard(reflector);
  };

  it('allows any caller when no role is required', () => {
    expect(guardRequiring().canActivate(contextFor(undefined))).toBe(true);
  });

  it('allows a user with a required role', () => {
    expect(
      guardRequiring([UserRole.Admin]).canActivate(
        contextFor({ role: UserRole.Admin }),
      ),
    ).toBe(true);
  });

  it('rejects a user without the required role', () => {
    expect(
      guardRequiring([UserRole.Admin]).canActivate(
        contextFor({ role: UserRole.User }),
      ),
    ).toBe(false);
  });

  it('rejects a caller with no user, such as an API-key request', () => {
    expect(
      guardRequiring([UserRole.Admin]).canActivate(contextFor(undefined)),
    ).toBe(false);
  });
});
