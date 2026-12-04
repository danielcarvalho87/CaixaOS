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
import { TransactionType } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/jwt-payload';
import { CategoriesService } from './categories.service';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Controller('workspaces/:wsId/categories')
@UseGuards(JwtAuthGuard)
export class CategoriesController {
  constructor(private readonly categoriesService: CategoriesService) {}

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Query('type') type?: string,
  ) {
    if (
      type &&
      !Object.values(TransactionType).includes(type as TransactionType)
    ) {
      throw new BadRequestException('Tipo de categoria inválido');
    }

    return this.categoriesService.findAll(
      user.userId,
      wsId,
      type as TransactionType | undefined,
    );
  }

  @Post()
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.categoriesService.create(user.userId, wsId, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.categoriesService.update(user.userId, wsId, id, dto);
  }

  @Delete(':id')
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('wsId') wsId: string,
    @Param('id') id: string,
  ) {
    return this.categoriesService.remove(user.userId, wsId, id);
  }
}
