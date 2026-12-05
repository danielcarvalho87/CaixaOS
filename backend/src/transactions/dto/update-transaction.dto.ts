import { TransactionStatus, TransactionType } from '@prisma/client';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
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
import { PAYMENT_METHODS, PaymentMethod } from './create-transaction.dto';

const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : value;

export class UpdateTransactionDto {
  @IsOptional()
  @IsUUID()
  accountId?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  categoryId?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  contactId?: string | null;

  @IsOptional()
  @Transform(emptyToNull)
  @IsUUID()
  projectId?: string | null;

  @IsOptional()
  @IsEnum(TransactionType)
  type?: TransactionType;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(180)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  amountCents?: number;

  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'competenceMonth deve estar no formato YYYY-MM',
  })
  competenceMonth?: string;

  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dueDate deve estar no formato YYYY-MM-DD',
  })
  dueDate?: string;

  @IsOptional()
  @Transform(emptyToNull)
  @IsDateString()
  paidAt?: string | null;

  @IsOptional()
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  @IsOptional()
  @Transform(emptyToNull)
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: PaymentMethod | null;

  @IsOptional()
  @IsBoolean()
  nfIssued?: boolean;

  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
