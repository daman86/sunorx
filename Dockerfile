# SunoRx: Node for the app, plus Python for the V2.2 engine demo at /v22.
FROM node:22-alpine
WORKDIR /app
# Python 3 + jsonschema for the V2.2 engine. If this step cannot complete, the image still
# builds: the classic demo works and /v22 reports "engine unavailable" (it never falls back).
RUN apk add --no-cache python3 py3-jsonschema || echo "WARNING: Python not installed; /v22 will report engine unavailable"
COPY server.js engine-bridge.js package.json ./
COPY public ./public
COPY bridge ./bridge
COPY engine ./engine
RUN mkdir -p /app/data && chown -R node:node /app
USER node
ENV PORT=3000 HOST=0.0.0.0
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:3000/api/health || exit 1
CMD ["node", "server.js"]
