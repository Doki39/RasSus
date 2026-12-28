FROM node:20-alpine AS build
WORKDIR /app

COPY services/management-service/package.json ./
RUN npm install

COPY services/management-service/tsconfig.json ./
COPY services/management-service/db ./db
COPY services/management-service/src ./src
COPY proto /proto
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PROTO_PATH=/proto/menu.proto

COPY services/management-service/package.json ./
RUN npm install --omit=dev

COPY --from=build /app/dist ./dist
COPY services/management-service/db ./db
COPY proto /proto

EXPOSE 3001 50051
CMD ["node", "dist/index.js"]