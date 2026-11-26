# SunoRx: no dependencies to install, just Node and the app files.
FROM node:22-alpine
WORKDIR /app
COPY server.js package.json ./
COPY public ./public
RUN mkdir -p /app/data && chown -R node:node /app
USER node
ENV PORT=3000
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/api/health || exit 1
CMD ["node", "server.js"]
