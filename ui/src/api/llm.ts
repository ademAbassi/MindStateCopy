import axios from "axios";
import { Scope , AvailableModel , DefaultModelResponse , DefaultModelPayload} from "../types";

const agents = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/llms`
});

// Get list of all available models
export const getAvailableModels = async (): Promise<AvailableModel[]> => {
    const res = await llm.get("");
    return res.data.models;
};

// Get the default model for a given scope
export const getDefaultModel = async (
    scope: Scope = "global",
    scope_id: string = "global"
): Promise<DefaultModelResponse> => {
    const res = await llm.get("/default", {
        params: { scope, scope_id },
    });
    return res.data;
};

// Set the default model for a scope
export const setDefaultModel = async (
    payload: DefaultModelPayload
): Promise<{ ok: boolean; applied: DefaultModelPayload }> => {
    const res = await llm.post("/default", payload);
    return res.data;
};