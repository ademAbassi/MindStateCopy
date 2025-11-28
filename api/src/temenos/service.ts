import { Injectable, HttpException } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class TemenosService {
    constructor(private readonly http: HttpService) {}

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
