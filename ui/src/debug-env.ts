// Debug helper to verify environment variables
console.log("=== Environment Variables Debug ===");
console.log("VITE_AI_URL:", import.meta.env.VITE_AI_URL);
console.log("VITE_KEYCLOAK_URL:", import.meta.env.VITE_KEYCLOAK_URL);
console.log("VITE_KEYCLOAK_REALM:", import.meta.env.VITE_KEYCLOAK_REALM);
console.log("VITE_KEYCLOAK_CLIENT_ID:", import.meta.env.VITE_KEYCLOAK_CLIENT_ID);
console.log("MODE:", import.meta.env.MODE);
console.log("DEV:", import.meta.env.DEV);
console.log("PROD:", import.meta.env.PROD);
console.log("=== End Debug ===");
