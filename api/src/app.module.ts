import { Module } from '@nestjs/common';
import { LlmService } from './ai/service';
import { LlmModule } from './ai/module';

@Module({
    imports: [LlmModule],
    providers: [LlmService],
    exports: [LlmService],
})
export class AppModule {}
