FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app

COPY package*.json ./
RUN npm ci --omit=dev

COPY knexfile.js ./
COPY src ./src

# Uploaded trip documents live here; mount a volume in production.
RUN mkdir -p uploads && chown -R node:node /app
USER node

EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://localhost:4000/ready || exit 1
CMD ["node", "src/server.js"]
