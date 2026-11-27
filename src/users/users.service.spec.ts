import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { createHash } from 'crypto';
import { MailService } from '../mail/mail.service';
import { UsersService } from './users.service';
import { UserRole } from './user-role';

type Row = Record<string, any>;

describe('UsersService', () => {
  let rows: Row[];
  let nextId: number;
  let mail: { sendInvitation: jest.Mock };
  let service: UsersService;

  const matches = (row: Row, where: Row) =>
    Object.entries(where).every(([key, value]) => row[key] === value);
  const repo = {
    create: (data: Row) => ({ ...data }),
    findOne: async ({ where }: { where: Row }) =>
      rows.find((row) => matches(row, where)) ?? null,
    find: async () => rows,
    count: async ({ where }: { where: Row }) =>
      rows.filter((row) => matches(row, where)).length,
    delete: async (id: number) => {
      rows = rows.filter((row) => row.id !== id);
    },
    save: async (row: Row) => {
      if (!row.id) {
        row.id = nextId++;
        rows.push(row);
      }
      return row;
    },
  };
  const user = (overrides: Row): Row => ({
    id: nextId++,
    email: 'u@x.com',
    firstName: 'U',
    lastName: 'X',
    role: UserRole.User,
    isActive: true,
    passwordHash: 'hash',
    inviteTokenHash: null,
    inviteExpiresAt: null,
    ...overrides,
  });
  const invite = (overrides: Row = {}) =>
    service.invite({
      email: ' New@X.com ',
      firstName: 'New',
      lastName: 'Person',
      ...overrides,
    });
  const sentToken = () =>
    new URL(mail.sendInvitation.mock.calls.at(-1)[0].link).searchParams.get(
      'token',
    )!;

  beforeEach(() => {
    rows = [];
    nextId = 1;
    mail = { sendInvitation: jest.fn().mockResolvedValue(undefined) };
    const config = {
      get: (key: string, fallback?: string) =>
        key === 'FRONTEND_URL' ? 'https://app.test/' : fallback,
    } as unknown as ConfigService;
    service = new UsersService(
      repo as any,
      config,
      mail as unknown as MailService,
    );
  });

  describe('invite', () => {
    it('creates a pending User and emails a single-use link', async () => {
      const { user: created, invitationSent } = await invite();

      expect(invitationSent).toBe(true);
      expect(created).toMatchObject({
        email: 'new@x.com',
        role: UserRole.User,
        status: 'pending',
      });
      const token = sentToken();
      expect(mail.sendInvitation.mock.calls[0][0].link).toBe(
        `https://app.test/accept-invite?token=${token}`,
      );
      // only the hash is stored
      expect(rows[0].inviteTokenHash).toBe(
        createHash('sha256').update(token).digest('hex'),
      );
      expect(rows[0].inviteTokenHash).not.toBe(token);
      const days =
        (created.inviteExpiresAt!.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(6.9);
      expect(days).toBeLessThanOrEqual(7);
    });

    it('keeps the Invitation and reports it when delivery fails', async () => {
      mail.sendInvitation.mockRejectedValue(new Error('down'));

      const result = await invite();

      expect(result.invitationSent).toBe(false);
      expect(rows).toHaveLength(1);
    });

    it('treats inviting a pending email as a resend with a new link', async () => {
      await invite();
      const first = sentToken();

      await invite({ role: UserRole.Admin });

      expect(rows).toHaveLength(1);
      expect(rows[0].role).toBe(UserRole.Admin);
      expect(sentToken()).not.toBe(first);
    });

    it('rejects an active User and a deactivated User', async () => {
      rows.push(user({ email: 'new@x.com' }));
      await expect(invite()).rejects.toThrow(ConflictException);

      rows[0].isActive = false;
      await expect(invite()).rejects.toThrow('reactivate');
    });

    it('rejects missing fields and unknown roles', async () => {
      await expect(invite({ firstName: '' })).rejects.toThrow(
        BadRequestException,
      );
      await expect(invite({ role: 'root' })).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('resend and revoke', () => {
    it('resend replaces the link; revoke deletes the pending User', async () => {
      await invite();
      const first = sentToken();
      await service.resend(rows[0].id);
      expect(sentToken()).not.toBe(first);

      await service.revoke(rows[0].id);
      expect(rows).toHaveLength(0);
    });

    it('refuses both once the User has accepted', async () => {
      rows.push(user({ id: 50 }));
      await expect(service.resend(50)).rejects.toThrow(ConflictException);
      await expect(service.revoke(50)).rejects.toThrow(ConflictException);
    });
  });

  describe('acceptInvitation', () => {
    it('sets the password, activates the User and burns the token', async () => {
      await invite();
      const token = sentToken();

      const accepted = await service.acceptInvitation(token, 'longenough');

      expect(accepted.status).toBe('active');
      expect(await bcrypt.compare('longenough', rows[0].passwordHash)).toBe(
        true,
      );
      await expect(
        service.acceptInvitation(token, 'longenough'),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects an expired Invitation and a short password', async () => {
      await invite();
      const token = sentToken();

      await expect(service.acceptInvitation(token, 'short')).rejects.toThrow(
        BadRequestException,
      );
      rows[0].inviteExpiresAt = new Date(Date.now() - 1000);
      await expect(
        service.acceptInvitation(token, 'longenough'),
      ).rejects.toThrow('expired');
    });
  });

  describe('update', () => {
    const admin = () =>
      user({ id: 1, email: 'a@x.com', role: UserRole.Admin });

    beforeEach(() => {
      nextId = 10;
    });

    it('lets one Admin change another User', async () => {
      rows.push(admin(), user({ id: 2 }));
      const updated = await service.update(
        2,
        { role: UserRole.Admin, isActive: false },
        { id: 1 },
      );
      expect(updated).toMatchObject({ role: UserRole.Admin, isActive: false });
    });

    it('blocks an Admin changing their own role or active state', async () => {
      rows.push(admin(), user({ id: 3, role: UserRole.Admin }));
      await expect(
        service.update(1, { role: UserRole.User }, { id: 1 }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        service.update(1, { isActive: false }, { id: 1 }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('blocks demoting or deactivating the last active Admin', async () => {
      rows.push(admin(), user({ id: 2 }));
      await expect(
        service.update(1, { role: UserRole.User }, { id: 2 }),
      ).rejects.toThrow('last active Admin');
      await expect(
        service.update(1, { isActive: false }, { id: 2 }),
      ).rejects.toThrow('last active Admin');
    });

    it('does not count a deactivated Admin as a spare', async () => {
      rows.push(admin(), user({ id: 2, role: UserRole.Admin, isActive: false }));
      await expect(
        service.update(1, { isActive: false }, { id: 3 }),
      ).rejects.toThrow('last active Admin');
    });

    it('refuses to change a pending User', async () => {
      await invite();
      await expect(
        service.update(rows[0].id, { role: UserRole.Admin }, { id: 99 }),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
