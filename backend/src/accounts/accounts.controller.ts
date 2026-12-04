import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/jwt-payload';
import { AccountsService } from './accounts.service';
import { CreateAccountDto } from './dto/create-account.dto';
import { UpdateAccountDto } from './dto/update-account.dto';

@Controller('workspaces/:wsId/accounts')
@UseGuards(JwtAuthGuard)
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    const showInactive = includeInactive !== 'false';
    return this.accountsService.findAll(user.userId, wsId, showInactive);
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Body() dto: CreateAccountDto,
  ) {
    return this.accountsService.create(user.userId, wsId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
    @Body() dto: UpdateAccountDto,
  ) {
    return this.accountsService.update(user.userId, wsId, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
  ) {
    return this.accountsService.remove(user.userId, wsId, id);
  }
}
