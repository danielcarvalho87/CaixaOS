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
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export const PAYMENT_METHODS = ['PIX', 'BOLETO', 'CARD', 'TED', 'CASH'] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const INSTALLMENT_MODES = ['DIVIDE_TOTAL', 'REPEAT_VALUE'] as const;
export type InstallmentMode = (typeof INSTALLMENT_MODES)[number];

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class CreateTransactionDto {
  @IsUUID()
  accountId!: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  categoryId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  contactId?: string;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsUUID()
  projectId?: string;

  @IsEnum(TransactionType)
  type!: TransactionType;

  @IsString()
  @MinLength(2)
  @MaxLength(180)
  description!: string;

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
  @IsEnum(TransactionStatus)
  status?: TransactionStatus;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsBoolean()
  nfIssued?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(60)
  installmentTotal?: number;

  @IsOptional()
  @IsIn(INSTALLMENT_MODES)
  installmentMode?: InstallmentMode;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
