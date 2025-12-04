import {Injectable, HttpException, Logger} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import CircuitBreaker from 'opossum';

@Injectable()
export class TemenosService {

    private readonly breaker: CircuitBreaker;

    private readonly logger = new Logger(TemenosService.name);

    /*
        Now, if Temenos is slow or starts failing:

        The breaker opens → your service returns 503 quickly

        After resetTimeout, it will try again with a half-open tests

        If successful → closes and resumes normal traffic
     */
    constructor(private readonly http: HttpService) {
        // Define a generic function that runs HTTP requests
        const httpCall = (config: any) =>
            firstValueFrom(this.http.request(config)).then((res) => res.data);

        this.breaker = new CircuitBreaker(httpCall, {
            timeout: 5000,          // 5s timeout for Temenos
            errorThresholdPercentage: 50, // open circuit when 50% of requests fail
            volumeThreshold: 10,    // minimum number of requests before tripping
            resetTimeout: 30000,    // try again after 30s
        });

        this.breaker.on('open', () =>
            this.logger.warn('Temenos circuit opened – failing fast.'),
        );
        this.breaker.on('halfOpen', () =>
            this.logger.log('Temenos circuit half-open – testing...'),
        );
        this.breaker.on('close', () =>
            this.logger.log('Temenos circuit closed – back to normal.'),
        );
    }

    private getAuthHeader() {
        return `Basic ${Buffer.from(
            `${process.env.T24_USERNAME}:${process.env.T24_PASSWORD}`,
        ).toString('base64')}`;
    }

    async getCustomer(customerId: string) {
        const url = `${process.env.T24_BASE_URL}/customers/${customerId}`;

        try {
            const response = await firstValueFrom(
                this.http.get(url, {
                    headers: {
                        Authorization: this.getAuthHeader(),
                        'Content-Type': 'application/json',
                    },
                }),
            );

            return response.data;
        } catch (error: any) {
            throw new HttpException(
                error.response?.data || 'T24 error',
                error.response?.status || 500,
            );
        }
    }

    async createCustomer(payload: any) {
        const url = `${process.env.T24_BASE_URL}/customers`;

        try {
            const response = await firstValueFrom(
                this.http.post(url, payload, {
                    headers: {
                        Authorization: this.getAuthHeader(),
                        'Content-Type': 'application/json',
                    },
                }),
            );

            return response.data;
        } catch (error: any) {
            throw new HttpException(error.response?.data || 'Error creating customer', 500);
        }
    }

    // ---------------------- FUNDS TRANSFER ----------------------- //

    async transferFunds(payload: any) {
        const url = `${process.env.T24_BASE_URL}/funds-transfer`;

        const response = await firstValueFrom(
            this.http.post(url, payload, {
                headers: {
                    Authorization: this.getAuthHeader(),
                    'Content-Type': 'application/json',
                },
            }),
        );

        return response.data;
    }

    // ---------------------- OFS MESSAGE ----------------------- //

    async sendOFSMessage(ofsString: string) {
        const url = `${process.env.T24_OFS_URL}`;

        try {
            const response = await firstValueFrom(
                this.http.post(
                    url,
                    { OFS: ofsString },
                    {
                        headers: {
                            Authorization: this.getAuthHeader(),
                            'Content-Type': 'application/json',
                        },
                    },
                ),
            );

            return response.data;
        } catch (error: any) {
            throw new HttpException(error.response?.data || 'OFS error', 500);
        }
    }
    /*
    const ofs = buildOFS("CUSTOMER", "INPUT", {
  NAME: "JOHN DOE",
  DOB: "1990-01-01",
});
     */
}
