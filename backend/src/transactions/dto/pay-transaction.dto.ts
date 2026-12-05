import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  Min,
} from 'class-validator';
import { PAYMENT_METHODS, PaymentMethod } from './create-transaction.dto';

const emptyToUndefined = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export class PayTransactionDto {
  @IsOptional()
  @Transform(emptyToUndefined)
  @IsDateString()
  paidAt?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  amountCents?: number;

  @IsOptional()
  @Transform(emptyToUndefined)
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: PaymentMethod;

  @IsOptional()
  @IsBoolean()
  nfIssued?: boolean;
}
