import axios from "axios";
import {Scope, AvailableModel, DefaultModelResponse, DefaultModelPayload, LLM} from "../types";
import { apiClient } from "./client/apiClient";


export interface LLMListResponse {
    llms: LLM[];
}

export interface DefaultLLMResponse {
    id: string;
    name: string;
}

export interface SetDefaultLLMPayload {
    id: string;
}

export const getLLMs = async (): Promise<LLMListResponse> => {
    const res = await apiClient.get("/llms");
    const models: string[] = res.data.models ?? [];

    return {
        llms: models.map((m) => ({
            id: m,
            name: m
        }))
    };
};

export const getDefaultLLM = async (
    scope: Scope = "global",
    scope_id: string = "global"
): Promise<DefaultLLMResponse> => {
    const res = await apiClient.get("/llms/default", {
        params: { scope, scope_id },
    });

    const model = res.data.model;

    return {
        id: model,
        name: model
    };
};

export const setDefaultLLM = async (
    payload: DefaultModelPayload
) => {
    const res = await apiClient.post("/llms/default", payload);
    return res.data;
};
