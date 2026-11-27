import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'crypto';
import { Repository } from 'typeorm';
import { MailService } from '../mail/mail.service';
import { User } from './user.entity';
import { UserResponse } from './user-response.type';
import { UserRole } from './user-role';

export const INVITATION_EXPIRY_DAYS = 7;
const MIN_PASSWORD_LENGTH = 8;

export type InviteInput = {
  email: string;
  firstName: string;
  lastName: string;
  role?: UserRole;
};

export type InvitationResult = {
  user: UserResponse;
  invitationSent: boolean;
};

@Injectable()
export class UsersService implements OnApplicationBootstrap {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
  ) {}

  async onApplicationBootstrap() {
    await this.ensureAdminUser();
  }

  findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email: email.toLowerCase().trim() },
    });
  }

  async list(): Promise<UserResponse[]> {
    const users = await this.userRepository.find({ order: { id: 'ASC' } });
    return users.map((user) => this.toResponse(user));
  }

  async invite(input: InviteInput): Promise<InvitationResult> {
    const email = input.email?.toLowerCase().trim();
    const firstName = input.firstName?.trim();
    const lastName = input.lastName?.trim();
    const role = input.role ?? UserRole.User;

    if (!email || !email.includes('@') || !firstName || !lastName) {
      throw new BadRequestException(
        'email, firstName and lastName are required',
      );
    }
    this.assertRole(role);

    const existing = await this.findByEmail(email);

    if (existing && this.statusOf(existing) === 'active') {
      throw new ConflictException('This email already belongs to a User');
    }
    if (existing && this.statusOf(existing) === 'deactivated') {
      throw new ConflictException(
        'This User is deactivated; reactivate them instead',
      );
    }

    // A pending User being invited again is a resend.
    const user = existing ?? this.userRepository.create({ email });
    user.firstName = firstName;
    user.lastName = lastName;
    user.role = role;
    user.isActive = true;
    user.passwordHash = null;

    return this.issueInvitation(user);
  }

  async resend(id: number): Promise<InvitationResult> {
    const user = await this.getPendingUser(id);
    return this.issueInvitation(user);
  }

  async revoke(id: number): Promise<void> {
    const user = await this.getPendingUser(id);
    await this.userRepository.delete(user.id);
  }

  async acceptInvitation(
    token: string,
    password: string,
  ): Promise<UserResponse> {
    if (!token || !password || password.length < MIN_PASSWORD_LENGTH) {
      throw new BadRequestException(
        `A token and a password of at least ${MIN_PASSWORD_LENGTH} characters are required`,
      );
    }

    const user = await this.userRepository.findOne({
      where: { inviteTokenHash: this.hashToken(token) },
    });

    if (!user || !user.inviteExpiresAt || user.inviteExpiresAt < new Date()) {
      throw new BadRequestException('This invitation is invalid or has expired');
    }

    user.passwordHash = await bcrypt.hash(password, 12);
    user.inviteTokenHash = null;
    user.inviteExpiresAt = null;

    return this.toResponse(await this.userRepository.save(user));
  }

  async update(
    id: number,
    changes: { role?: UserRole; isActive?: boolean },
    actor: { id: number },
  ): Promise<UserResponse> {
    const user = await this.userRepository.findOne({ where: { id } });

    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (this.statusOf(user) === 'pending') {
      throw new BadRequestException(
        'A pending User cannot be changed; resend or revoke the invitation',
      );
    }
    if (changes.role !== undefined) {
      this.assertRole(changes.role);
    }
    if (changes.isActive !== undefined && typeof changes.isActive !== 'boolean') {
      throw new BadRequestException('isActive must be a boolean');
    }

    const roleChanges =
      changes.role !== undefined && changes.role !== user.role;
    const activeChanges =
      changes.isActive !== undefined && changes.isActive !== user.isActive;

    if ((roleChanges || activeChanges) && user.id === actor.id) {
      throw new ForbiddenException(
        'You cannot change your own role or active state',
      );
    }

    const losesAdmin =
      user.role === UserRole.Admin &&
      user.isActive &&
      ((roleChanges && changes.role !== UserRole.Admin) ||
        (activeChanges && changes.isActive === false));

    if (losesAdmin) {
      const activeAdmins = await this.userRepository.count({
        where: { role: UserRole.Admin, isActive: true },
      });
      if (activeAdmins <= 1) {
        throw new ConflictException(
          'The last active Admin cannot be demoted or deactivated',
        );
      }
    }

    if (changes.role !== undefined) {
      user.role = changes.role;
    }
    if (changes.isActive !== undefined) {
      user.isActive = changes.isActive;
    }

    return this.toResponse(await this.userRepository.save(user));
  }

  toResponse(user: User): UserResponse {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      isActive: user.isActive,
      status: this.statusOf(user),
      inviteExpiresAt: user.inviteExpiresAt ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private statusOf(user: User): UserResponse['status'] {
    if (!user.passwordHash) {
      return 'pending';
    }
    return user.isActive ? 'active' : 'deactivated';
  }

  private assertRole(role: unknown): asserts role is UserRole {
    if (!Object.values(UserRole).includes(role as UserRole)) {
      throw new BadRequestException(
        `role must be one of: ${Object.values(UserRole).join(', ')}`,
      );
    }
  }

  private async getPendingUser(id: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });

    if (!user) {
      throw new NotFoundException('User not found');
    }
    if (this.statusOf(user) !== 'pending') {
      throw new ConflictException('This User has already accepted');
    }
    return user;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  // The Invitation is saved before the email goes out, so a failed delivery
  // leaves a pending Invitation the Admin can resend.
  private async issueInvitation(user: User): Promise<InvitationResult> {
    const token = randomBytes(32).toString('hex');
    user.inviteTokenHash = this.hashToken(token);
    user.inviteExpiresAt = new Date(
      Date.now() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
    );
    const saved = await this.userRepository.save(user);

    const frontendUrl = this.configService
      .get<string>('FRONTEND_URL', 'http://localhost:3010')
      .replace(/\/+$/, '');
    let invitationSent = true;

    try {
      await this.mailService.sendInvitation({
        to: saved.email,
        firstName: saved.firstName,
        link: `${frontendUrl}/accept-invite?token=${token}`,
        expiresInDays: INVITATION_EXPIRY_DAYS,
      });
    } catch (error) {
      invitationSent = false;
      this.logger.error(
        `Invitation email to user ${saved.id} failed: ${(error as Error).message}`,
      );
    }

    return { user: this.toResponse(saved), invitationSent };
  }

  private async ensureAdminUser(): Promise<void> {
    const email = this.configService
      .get<string>('ADMIN_EMAIL', 'admin@example.com')
      .toLowerCase()
      .trim();
    const existingAdmin = await this.findByEmail(email);

    if (existingAdmin) {
      return;
    }

    const password = this.configService.get<string>(
      'ADMIN_PASSWORD',
      'admin123',
    );
    const firstName = this.configService.get<string>(
      'ADMIN_FIRST_NAME',
      'Admin',
    );
    const lastName = this.configService.get<string>('ADMIN_LAST_NAME', 'User');
    const passwordHash = await bcrypt.hash(password, 12);

    await this.userRepository.save({
      email,
      passwordHash,
      firstName,
      lastName,
      role: UserRole.Admin,
      isActive: true,
    });
  }
}
