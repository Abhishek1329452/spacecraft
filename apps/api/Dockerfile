FROM node:22-alpine
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

COPY prisma/schema.prisma prisma/schema.prisma
COPY prisma/migrations prisma/migrations
COPY prisma/seed.ts prisma/seed.ts
COPY prisma.config.ts ./
COPY packages/shared packages/shared
COPY apps/api apps/api
ENV DATABASE_URL=postgresql://build:build@localhost:5432/spacecraft?schema=public
ENV JWT_SECRET=build-only-secret-do-not-use-for-runtime-0123456789
RUN npm run db:generate && npm run build -w @spacecraft/shared && npm run build -w @spacecraft/api

WORKDIR /workspace/apps/api
ENV NODE_ENV=production
EXPOSE 4000
CMD ["npm", "run", "start", "-w", "@spacecraft/api"]
