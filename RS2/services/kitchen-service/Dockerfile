FROM node:20-alpine AS build
WORKDIR /app

COPY services/kitchen-service/package.json ./
RUN npm install

COPY services/kitchen-service/tsconfig.json ./
COPY services/kitchen-service/db ./db
COPY services/kitchen-service/src ./src
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

COPY services/kitchen-service/package.json ./
RUN npm install --omit=dev

COPY --from=build /app/dist ./dist
COPY services/kitchen-service/db ./db

EXPOSE 3003
CMD ["node", "dist/index.js"]