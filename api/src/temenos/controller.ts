import {Body, Controller, Get, Param, Post, UseGuards} from '@nestjs/common';
import { TemenosService } from './service';
import { CreateCustomerDto } from './dto/create-customer';
import { FundsTransferDto } from './dto/funds-transfer';
import {JwtAuthGuard} from "../auth/jwt-auth.guard";
import {ApiKeyGuard} from "../auth/api-key.guard";
import {RolesGuard} from "../auth/roles.guard";
import {Roles} from "../auth/roles.decorator";
import {Role} from "../auth/roles.enum";

@Controller('temenos')
@UseGuards(JwtAuthGuard, RolesGuard) // ← Protect all endpoints in this controller
export class TemenosController {
    constructor(private readonly temenosService: TemenosService) {}

    @Get('customer/:id')
    @Roles(Role.ADMIN, Role.USER)
    async getCustomer(@Param('id') id: string) {
        return this.temenosService.getCustomer(id);
    }

    @Post('customer')
    @Roles(Role.ADMIN)
    createCustomer(@Body() dto: CreateCustomerDto) {
        return this.temenosService.createCustomer(dto);
    }

    // ⛔ Only admins can transfer funds
    @UseGuards(ApiKeyGuard)
    @Post('transfer')
    @Roles(Role.ADMIN)
    transferFunds(@Body() dto: FundsTransferDto) {
        return this.temenosService.transferFunds(dto);
    }

    @Post('ofs')
    @Roles(Role.ADMIN)
    sendOFS(@Body('ofs') ofs: string) {
        return this.temenosService.sendOFSMessage(ofs);
    }

}
