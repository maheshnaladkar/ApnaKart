# ApnaKart: one image that builds the web app and serves it together with the API.
# docker build -t apnakart . && docker run -p 5000:5000 --env-file backend/.env apnakart

# ---- 1. build the frontend (React + Vite)
FROM node:20-alpine AS web
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
# Leave VITE_API_URL unset: the built app then calls /api on its own address
RUN npm run build

# ---- 2. API + built web app
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY backend/ ./
COPY --from=web /app/frontend/dist /app/frontend/dist
# Uploaded images and partner documents live here: mount a volume so they survive restarts
RUN mkdir -p uploads/private && chown -R node:node /app
VOLUME ["/app/backend/uploads"]
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "server.js"]
