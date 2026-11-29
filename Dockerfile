FROM node:20-alpine
WORKDIR /app

# Copy server package definitions and install production dependencies
COPY server/package*.json ./server/
RUN cd server && npm ci --omit=dev

# Copy server code and assets cleanly
COPY server/ ./server/
COPY assets/venues_seed.json ./assets/venues_seed.json

RUN chown -R node:node /app
USER node

ENV PORT=10000
ENV NODE_ENV=production

EXPOSE 10000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 10000) + '/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.js"]
