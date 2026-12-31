FROM node:22-bookworm-slim AS build
WORKDIR /opt/umbra
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm test && npm prune --omit=dev
FROM node:22-alpine
# Runtime launches node directly. Keep package managers out of the serving image.
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /opt/umbra
COPY --from=build /opt/umbra/node_modules node_modules
COPY --from=build /opt/umbra/dist dist
COPY --from=build /opt/umbra/public public
COPY data data
ENV HOST=0.0.0.0
USER node
EXPOSE 3000
CMD ["node","dist/main.js"]
