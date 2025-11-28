import { IsString, IsNotEmpty } from 'class-validator';

export class CreateCustomerDto {
    @IsString()
    @IsNotEmpty()
    firstName: string | undefined;

    @IsString()
    @IsNotEmpty()
    lastName: string | undefined;

    @IsString()
    dateOfBirth: string | undefined;

    @IsString()
    address: string | undefined;
}
