import { apiClient } from "../client/apiClient";

// -------- GET: List all CVs --------
export const getCVs = async () => {
    const res = await apiClient.get("/api/cvs/");
    return res.data;
};

// -------- GET: Single CV by ID --------
export const getCVById = async (cvId: number) => {
    const res = await apiClient.get(`/api/cvs/${cvId}`);
    return res.data;
};

// -------- POST: Find opportunities for a CV --------
export const findOpportunities = async (cvId: number) => {
    const res = await apiClient.post(`/api/cvs/${cvId}/find-opportunities`);
    return res.data;
};

// -------- POST: Upload CV + Match --------
export const uploadAndMatch = async (file: File, topN: number = 10) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("top_n", String(topN));

    const res = await apiClient.post("/api/cvs/upload-and-match", formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });

    return res.data;
};

// -------- POST: Upload Multiple CVs --------
export async function uploadMultipleCVs(files: File[]) {
    const form = new FormData();
    files.forEach(f => form.append("files", f));

    const res = await apiClient.post("/api/cvs/upload-multiple", form, {
        headers: { "Content-Type": "multipart/form-data" }
    });

    return res.data;
}

// ========== NOUVELLE FONCTION : Télécharger un CV ==========
export const downloadCV = async (cvId: number, filename?: string) => {
    try {
        console.log(`Starting download for CV ${cvId}`);
        
        const res = await apiClient.get(`/api/cvs/${cvId}/download`, {
            responseType: 'blob',
            headers: {
                'Accept': 'application/pdf',
            }
        });
        
        // Vérifier que la réponse contient des données
        if (!res.data || res.data.size === 0) {
            throw new Error('Empty response from server');
        }
        
        console.log(`Download response received, size: ${res.data.size} bytes`);
        console.log('Response headers:', res.headers);
        
        // Extraire le nom de fichier
        let downloadFilename = filename || `CV_${cvId}.pdf`;
        const contentDisposition = res.headers['content-disposition'];
        
        if (contentDisposition) {
            console.log('Content-Disposition:', contentDisposition);
            
            // Essayer d'extraire le nom de fichier avec filename*
            const utf8Match = contentDisposition.match(/filename\*=UTF-8''([^;]+)/i);
            if (utf8Match && utf8Match[1]) {
                downloadFilename = decodeURIComponent(utf8Match[1]);
            } else {
                // Essayer avec filename simple
                const simpleMatch = contentDisposition.match(/filename=["']?([^"';]+)["']?/i);
                if (simpleMatch && simpleMatch[1]) {
                    downloadFilename = simpleMatch[1];
                }
            }
        }
        
        // Vérifier le type MIME
        const contentType = res.headers['content-type'] || res.headers['Content-Type'];
        console.log('Content-Type:', contentType);
        
        if (contentType && !contentType.includes('pdf')) {
            console.warn(`Expected PDF but got: ${contentType}`);
        }
        
        // Créer le blob
        const blob = new Blob([res.data], { 
            type: contentType || 'application/pdf' 
        });
        
        if (blob.size === 0) {
            throw new Error('Downloaded file is empty (0 bytes)');
        }
        
        console.log(`Blob created, size: ${blob.size} bytes`);
        
        // Créer l'URL blob
        const url = window.URL.createObjectURL(blob);
        
        // Créer le lien de téléchargement
        const link = document.createElement('a');
        link.href = url;
        link.download = downloadFilename;
        
        // Ajouter au DOM et cliquer
        document.body.appendChild(link);
        link.click();
        
        // Nettoyer
        setTimeout(() => {
            document.body.removeChild(link);
            window.URL.revokeObjectURL(url);
            console.log(`CV ${cvId} downloaded successfully as ${downloadFilename}`);
        }, 100);
        
        return true;
        
    } catch (error) {
        console.error('Error downloading CV:', error);
        
        // Fallback: ouvrir dans un nouvel onglet
        try {
            console.log('Trying fallback download method...');
            const downloadUrl = `${apiClient.defaults.baseURL}/api/cvs/${cvId}/download`;
            window.open(downloadUrl, '_blank');
            return true;
        } catch (fallbackError) {
            console.error('Fallback also failed:', fallbackError);
            throw new Error(`Failed to download CV: ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
    }
};

// Fonction pour tester le téléchargement
export const testDownloadCV = async (cvId: number) => {
    try {
        const res = await apiClient.get(`/api/cvs/${cvId}/test-download`);
        return res.data;
    } catch (error) {
        console.error('Test download failed:', error);
        throw error;
    }
};

// Fonction pour obtenir l'URL de téléchargement
export const getCVDownloadURL = (cvId: number) => {
    return `${apiClient.defaults.baseURL}/api/cvs/${cvId}/download`;
};

// ========== Phase 4: CRUD Operations ==========

// -------- POST: Upload CV (Without Matching) --------
export const uploadCV = async (file: File, categorize: boolean = true) => {
    const formData = new FormData();
    formData.append("file", file);

    const res = await apiClient.post(`/api/cvs?categorize=${categorize}`, formData, {
        headers: {
            "Content-Type": "multipart/form-data",
        },
    });

    return res.data;
};

// -------- DELETE: Delete CV --------
export const deleteCV = async (cvId: number) => {
    const res = await apiClient.delete(`/api/cvs/${cvId}`);
    return res.data;
};

export const bulkDeleteCVs = async (cvIds: number[]) => {
    const res = await apiClient.request({
        url: "/api/cvs/bulk",
        method: "DELETE",
        data: { cv_ids: cvIds },
    });

    return res.data;
};

