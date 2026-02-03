import axios from "axios";
import { Scope, AvailableModel, DefaultModelResponse, DefaultModelPayload, LLM } from "../types";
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

    // Check if the response already contains LLM objects as described by the USER
    // The USER specified that it returns LLM objects with id, name, provider, description
    if (res.data.llms && Array.isArray(res.data.llms)) {
        return { llms: res.data.llms };
    }

    // Fallback if the API returns a 'models' field with strings or objects
    const models = res.data.models ?? [];
    return {
        llms: models.map((m: any) => {
            if (typeof m === 'string') {
                return { id: m, name: m };
            }
            return m as LLM;
        })
    };
};

export const getDefaultLLM = async (
    scope: Scope,
    scope_id: string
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

export interface EffectiveLLMResponse {
  model: string;      // e.g. "gpt-5-mini"
  source: string;     // "user" | "workspace" | "client" | "global" | "fallback"
  scope?: string;
  scope_id?: string;
}

export const getUserEffectiveDefault = async (userId: string): Promise<EffectiveLLMResponse> => {
  const res = await apiClient.get("/llms/default/effective", {
    params: { user_id: userId },
  });
  // example response: { model: "gpt-5-mini", source: "workspace", scope: "workspace", scope_id: "..." }
  return res.data as EffectiveLLMResponse;
};


export const setDefaultLLM = async (
    payload: DefaultModelPayload
) => {
    const res = await apiClient.post("/llms/default", payload);
    return res.data;
};
