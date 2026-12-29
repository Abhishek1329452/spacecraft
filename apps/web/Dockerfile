FROM node:22-alpine
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/shared/package.json packages/shared/package.json
RUN npm ci

COPY prisma/schema.prisma prisma/schema.prisma
COPY prisma.config.ts ./
COPY packages/shared packages/shared
COPY apps/web apps/web
ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL
ENV DATABASE_URL=postgresql://build:build@localhost:5432/spacecraft?schema=public
RUN npm run db:generate && npm run build -w @spacecraft/shared && npm run build -w @spacecraft/web

WORKDIR /workspace/apps/web
ENV NODE_ENV=production
ENV PORT=3000
EXPOSE 3000
CMD ["npm", "run", "start", "-w", "@spacecraft/web"]
