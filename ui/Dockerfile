# ---- Stage 1: Build the Vite app ----
FROM node:20-alpine AS build

WORKDIR /app

# Declare build-time arguments for Vite, keep empty for dev build
# FIXME local
ARG VITE_KEYCLOAK_URL="http://localhost:8080"
ARG VITE_KEYCLOAK_REALM="mindstate"
ARG VITE_KEYCLOAK_CLIENT_ID="mindstate-ui"
ARG VITE_AI_URL="http://localhost:8000/ai"
ARG VITE_OCR_API_URL="https://ocrayet2.preprodmindstate.cloud/ocr"
#https://ocrv2.preprodmindstate.cloud/ocr
ARG VITE_OCR_MOCK_MODE="false"

# Export them as environment variables so Vite can read them
ENV VITE_KEYCLOAK_URL=${VITE_KEYCLOAK_URL}
ENV VITE_KEYCLOAK_REALM=${VITE_KEYCLOAK_REALM}
ENV VITE_KEYCLOAK_CLIENT_ID=${VITE_KEYCLOAK_CLIENT_ID}
ENV VITE_AI_URL=${VITE_AI_URL}
ENV VITE_OCR_API_URL=${VITE_OCR_API_URL}
ENV VITE_OCR_MOCK_MODE=${VITE_OCR_MOCK_MODE}

# Copy package files
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy source code
COPY . .

RUN npm install react-hot-toast@^2.6.0

# Build the app **with the correct VITE_* values**
RUN npm run build

# ---- Stage 2: Nginx for serving ----
FROM docker.io/library/nginx:alpine

# Remove default nginx website
RUN rm -rf /usr/share/nginx/html/*

# Copy build output
COPY --from=build /app/dist /usr/share/nginx/html

# Copy custom Nginx config
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
