// src/api/jobDescription.ts
import axios from "axios";

// Base URL must match FastAPI router prefix: /api/job-descriptions
const jdApi = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/api/job-descriptions`
});

// -------- GET: List all Job Descriptions --------
export const getJobDescriptions = async () => {
    const res = await jdApi.get("/");
    return res.data;
};

// -------- GET: Job Description by ID --------
export const getJobDescriptionById = async (jdId: number) => {
    const res = await jdApi.get(`/${jdId}`);
    return res.data;
};

// -------- POST: Matching — Find profiles for an existing JD --------
export const findProfilesForJD = async (jdId: number) => {
    const res = await jdApi.post(`/${jdId}/find-profiles`);
    return res.data;
};

// -------- POST: Upload JD + Match --------
export const uploadJDAndMatch = async (file: File, topN: number = 10) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("top_n", String(topN));

    const res = await jdApi.post("/upload-and-match", formData, {
        headers: {
            "Content-Type": "multipart/form-data"
        }
    });

    return res.data;
};

// -------- POST: Create JD from text + Match --------
export const createJDFromTextAndMatch = async (rawText: string, topN: number = 10) => {
    const res = await jdApi.post(
        "/create-and-match",
        {
            raw_text: rawText,
            top_n: topN
        }
    );

    return res.data;
};
