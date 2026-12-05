FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json ./
COPY client/package.json client/package.json
COPY server/package.json server/package.json

RUN npm ci --omit=dev --workspace=server --include-workspace-root

COPY server ./server

ENV NODE_ENV=production
EXPOSE 5000

CMD ["node", "server/src/server.js"]
