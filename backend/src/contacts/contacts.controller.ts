import {
  BadRequestException,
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
import { ContactsService } from './contacts.service';
import {
  CONTACT_ROLES,
  ContactRole,
  CreateContactDto,
} from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';

@Controller('workspaces/:wsId/contacts')
@UseGuards(JwtAuthGuard)
export class ContactsController {
  constructor(private readonly contactsService: ContactsService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Query('role') role?: string,
    @Query('search') search?: string,
  ) {
    if (role && !CONTACT_ROLES.includes(role as ContactRole)) {
      throw new BadRequestException('Papel de contato inválido');
    }

    return this.contactsService.findAll(user.userId, wsId, {
      role: role as ContactRole | undefined,
      search,
    });
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Body() dto: CreateContactDto,
  ) {
    return this.contactsService.create(user.userId, wsId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
    @Body() dto: UpdateContactDto,
  ) {
    return this.contactsService.update(user.userId, wsId, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
  ) {
    return this.contactsService.remove(user.userId, wsId, id);
  }
}
