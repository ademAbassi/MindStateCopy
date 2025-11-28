import { Module } from '@nestjs/common';
import { LlmService } from './llm/service';
import { LlmModule } from './llm/module';
import {AuthModule} from "./auth/module";
import {TemenosModule} from "./temenos/module";

@Module({
    imports: [
        TemenosModule,   // <— All Temenos features now available
        AuthModule,      // optional
        LlmModule,       // optional
        ],
    providers: [LlmService],
    exports: [LlmService],
})
export class AppModule {}
