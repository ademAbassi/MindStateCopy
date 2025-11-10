import axios from "axios";

const documents = axios.create({
    baseURL: `${import.meta.env.VITE_AI_URL}/documents`,
});

export async function uploadToMinio(clientId: string, file: File) {
    const formData = new FormData();
    formData.append("client_id", clientId);
    formData.append("file", file);

    try {
        const response = await documents.post("/upload", formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });

        return response.data;
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Upload failed";
        throw new Error(message);
    }
}

export async function uploadToMinioWithEmbeddings(clientId: string, file: File) {
    const formData = new FormData();
    formData.append("client_id", clientId);
    formData.append("file", file);

    try {
        const response = await documents.post("/upload-embed", formData, {
            headers: {
                "Content-Type": "multipart/form-data",
            },
        });

        return response.data;
    } catch (error: any) {
        const message = error.response?.data?.detail || error.message || "Upload and Embed failed";
        throw new Error(message);
    }
}
