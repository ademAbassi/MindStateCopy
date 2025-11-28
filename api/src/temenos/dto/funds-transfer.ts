import { IsString, IsNumber } from 'class-validator';

export class FundsTransferDto {
    @IsString()
    debitAccount: string | undefined;

    @IsString()
    creditAccount: string | undefined;

    @IsNumber()
    amount: number | undefined;

    @IsString()
    currency: string | undefined;

    @IsString()
    narration: string | undefined;
}
