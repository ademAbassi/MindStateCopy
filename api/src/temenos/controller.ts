import {Body, Controller, Get, Param, Post} from '@nestjs/common';
import { TemenosService } from './service';
import { CreateCustomerDto } from './dto/create-customer';
import { FundsTransferDto } from './dto/funds-transfer';

@Controller('temenos')
export class TemenosController {
    constructor(private readonly temenosService: TemenosService) {}

    @Get('customer/:id')
    async getCustomer(@Param('id') id: string) {
        return this.temenosService.getCustomer(id);
    }

    @Post('customer')
    createCustomer(@Body() dto: CreateCustomerDto) {
        return this.temenosService.createCustomer(dto);
    }

    @Post('transfer')
    transferFunds(@Body() dto: FundsTransferDto) {
        return this.temenosService.transferFunds(dto);
    }

    @Post('ofs')
    sendOFS(@Body('ofs') ofs: string) {
        return this.temenosService.sendOFSMessage(ofs);
    }

}
