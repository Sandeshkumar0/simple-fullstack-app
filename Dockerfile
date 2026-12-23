FROM node:22-bookworm-slim AS api
WORKDIR /app
COPY server/package*.json ./
RUN npm ci --omit=dev && mkdir data && chown node:node data
COPY server/*.js ./
USER node
EXPOSE 5000
CMD ["node", "server.js"]

FROM node:22-bookworm-slim AS client-build
WORKDIR /app
COPY client/package*.json ./
RUN npm ci
COPY client ./
RUN npm run build

FROM nginx:stable-alpine AS web
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=client-build /app/dist /usr/share/nginx/html
