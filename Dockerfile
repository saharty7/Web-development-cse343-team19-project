FROM node:24-bookworm-slim

WORKDIR /app

COPY server/package*.json ./server/

RUN cd server && npm ci --omit=dev

COPY server ./server
COPY docs ./docs

WORKDIR /app/server

CMD ["npm", "start"]
