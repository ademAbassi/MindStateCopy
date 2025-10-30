// Nest
import { HttpService } from '@nestjs/axios';
import { Injectable } from '@nestjs/common';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class LlmService {
    constructor(private http: HttpService) {}

    async chat(clientId: string, userMessage: string) {
        const fastApiUrl = process.env.FASTAPI_URL || 'http://fastapi:8000/chat';
        const payload = { client_id: clientId, user_message: userMessage };
        const headers = {
            Authorization: `Bearer ${process.env.SERVICE_API_KEY}`, // service-to-service auth
            'X-Client-Id': clientId,
        };
        const resp = await firstValueFrom(this.http.post(fastApiUrl, payload, { headers }));
        return resp.data;
    }
}
