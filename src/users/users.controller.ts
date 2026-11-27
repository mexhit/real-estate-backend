import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Req,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { InviteInput, UsersService } from './users.service';
import { UserResponse } from './user-response.type';
import { UserRole } from './user-role';

@Controller('users')
@Roles(UserRole.Admin)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  list() {
    return this.usersService.list();
  }

  @Post('invitations')
  invite(@Body() body: InviteInput) {
    return this.usersService.invite(body ?? ({} as InviteInput));
  }

  @Post(':id/invitation/resend')
  @HttpCode(200)
  resend(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.resend(id);
  }

  @Delete(':id/invitation')
  @HttpCode(204)
  async revoke(@Param('id', ParseIntPipe) id: number) {
    await this.usersService.revoke(id);
  }

  @Patch(':id')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() body: { role?: UserRole; isActive?: boolean },
    @Req() request: { user: UserResponse },
  ) {
    return this.usersService.update(id, body ?? {}, request.user);
  }
}
