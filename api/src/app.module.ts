import { Module } from '@nestjs/common';
import { LlmService } from './llm/service';
import { LlmModule } from './llm/module';


@Module({
    imports: [LlmModule],
    providers: [LlmService],
    exports: [LlmService],
})
export class AppModule {}
