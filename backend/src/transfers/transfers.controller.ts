import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AuthenticatedUser } from '../auth/types/jwt-payload';
import { CreateProLaboreDto } from './dto/create-pro-labore.dto';
import { TransfersService } from './transfers.service';

@Controller('transfers')
@UseGuards(JwtAuthGuard)
export class TransfersController {
  constructor(private readonly transfersService: TransfersService) {}

  @Post('pro-labore')
  createProLabore(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProLaboreDto,
  ) {
    return this.transfersService.createProLabore(user.userId, dto);
  }
}
