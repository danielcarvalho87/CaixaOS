import { TransactionStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import {
  PAYMENT_METHODS,
  PaymentMethod,
} from '../../transactions/dto/create-transaction.dto';

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class CreateProLaboreDto {
  @IsUUID()
  businessAccountId!: string;

  @IsUUID()
  personalAccountId!: string;

  @IsInt()
  @Min(1)
  amountCents!: number;

  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'competenceMonth deve estar no formato YYYY-MM',
  })
  competenceMonth!: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dueDate deve estar no formato YYYY-MM-DD',
  })
  dueDate!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsDateString()
  paidAt?: string;

  @IsOptional()
  @IsIn([TransactionStatus.PAID, TransactionStatus.PENDING])
  status?: TransactionStatus;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  description?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  businessCategoryId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  personalCategoryId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
