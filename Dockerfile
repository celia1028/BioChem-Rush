FROM node:24-alpine AS build
WORKDIR /app
COPY . .
RUN node scripts/build_public.mjs

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4180 DATABASE_PATH=/data/biochem.sqlite
COPY --from=build --chown=node:node /app/public ./public
COPY --chown=node:node server ./server
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 4180
CMD ["node", "server/index.mjs"]
