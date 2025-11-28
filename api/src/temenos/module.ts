import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { TemenosService } from './service';
import {TemenosController} from "./controller";

@Module({
    imports: [HttpModule],
    controllers: [TemenosController],
    providers: [TemenosService],
    exports: [TemenosService],
})
export class TemenosModule {}
