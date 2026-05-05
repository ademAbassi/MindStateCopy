    /* ------------------------ Generate Discussion Report (PDF) ----------- */
    const handleGenerateReport = async (retryCount = 0) => {
        if (!activeConversationId || !userId) return;
        setIsGeneratingReport(true);
        setShowHeaderMenu(false);
        
        const maxRetries = 3;
        const retryDelay = 1000 * (retryCount + 1); // Exponential backoff
        
        try {
            let pdfBlob: Blob | null = null;
            
            try {
                pdfBlob = await generateConversationReport(activeConversationId, userId);
            } catch (err: any) {
                // Retry on network errors or timeouts
                if (retryCount < maxRetries && (err.code === 'ECONNABORTED' || err.code === 'ERR_NETWORK' || err.response?.status === 503)) {
                    console.warn(`[REPORT] Retry ${retryCount + 1}/${maxRetries} after ${retryDelay}ms`, err);
                    await new Promise(resolve => setTimeout(resolve, retryDelay));
                    return handleGenerateReport(retryCount + 1);
                }
                throw err;
            }
            
            if (!pdfBlob || pdfBlob.size === 0) {
                throw new Error("Rapport vide reçu du serveur");
            }
            
            // Verify it's actually a PDF
            if (!pdfBlob.type.includes('pdf') && !pdfBlob.type.includes('octet-stream')) {
                console.warn("[REPORT] Unexpected blob type:", pdfBlob.type);
            }

            // Download the PDF with proper encoding
            const url = URL.createObjectURL(pdfBlob);
            const a = document.createElement("a");
            a.href = url;
            
            // Use ISO-8859-1 encoding for filename to avoid special character issues
            const timestamp = new Date().toISOString().split('T')[0];
            const filename = `Rapport_Discussion_${timestamp}.pdf`;
            a.download = filename;
            a.style.display = "none";
            
            document.body.appendChild(a);
            
            // Trigger download
            a.click();
            
            // Cleanup
            setTimeout(() => {
                document.body.removeChild(a);
                URL.revokeObjectURL(url);
            }, 100);
            
            toast.success("Rapport téléchargé avec succès !");
        } catch (err: any) {
            console.error("[REPORT] Generation error:", err);
            
            // Provide detailed error message
            let errorMsg = t.reportError;
            if (err.response?.status === 403) {
                errorMsg = "Accès refusé : vous n'avez pas les droits pour générer ce rapport.";
            } else if (err.response?.status === 404) {
                errorMsg = "Conversation introuvable.";
            } else if (err.response?.status === 500) {
                errorMsg = "Erreur serveur lors de la génération du rapport. Veuillez réessayer.";
            } else if (err.code === 'ECONNABORTED') {
                errorMsg = "Délai d'attente dépassé. Le rapport est trop volumineux.";
            }
            
            toast.error(errorMsg);
        } finally {
            setIsGeneratingReport(false);
        }
    };
