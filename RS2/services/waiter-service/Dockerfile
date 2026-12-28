FROM node:20-alpine AS build
WORKDIR /app

COPY services/waiter-service/package.json ./
RUN npm install

COPY services/waiter-service/tsconfig.json ./
COPY services/waiter-service/db ./db
COPY services/waiter-service/src ./src
COPY proto /proto
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PROTO_PATH=/proto/menu.proto

COPY services/waiter-service/package.json ./
RUN npm install --omit=dev

COPY --from=build /app/dist ./dist
COPY services/waiter-service/db ./db
COPY proto /proto

EXPOSE 3002
CMD ["node", "dist/index.js"]